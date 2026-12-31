/**
 * Responses (admin): list with search, filters and sorting, one response with its files,
 * file download, and Excel export. Exports and downloads are written to the audit log.
 */
const fs = require("fs");
const ExcelJS = require("exceljs");
const { Op, literal } = require("sequelize");
const { validate: isUuid } = require("uuid");
const { sequelize, Form, FormVersion, Submission, SubmissionFile } = require("../../models");
const { allFields, questionText } = require("../../utils/formDefinition");
const { respondentName } = require("../../utils/respondentName");
const { responseLink } = require("../../utils/responseLink");
const { likeContains } = require("../../utils/search");
const { direction } = require("../../utils/sortOrder");
const { servedType } = require("../../utils/fileContent");
const storage = require("../../services/fileStorage");
const { writeEntry } = require("../../services/auditService");
const { assertFormAccess, canUseForm } = require("../../services/formAccess");

const TZ = process.env.SYSTEM_TIMEZONE || "Africa/Addis_Ababa";
const KEY = /^[a-z][a-z0-9_]{0,59}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_EXPORT = 20000;

const fail = (res, status, message) => res.status(status).json({ success: false, message });
const err = (status, message) => Object.assign(new Error(message), { status });
const handleError = (res, error, fallback) => {
  if (error.status) return fail(res, error.status, error.message);
  console.error(fallback, error);
  return fail(res, 500, fallback);
};

const clientOf = (req) => ({ ip: String(req.ip || "").slice(0, 64) || null, user_agent: String(req.get("user-agent") || "").slice(0, 500) || null });
const audit = (req, row) =>
  writeEntry({
    actor_id: req.user.user_id,
    actor_name: req.user.full_name,
    actor_email: req.user.email,
    session_id: req.session_id ?? null,
    outcome: "success",
    status_code: 200,
    method: req.method,
    path: req.originalUrl.split("?")[0].replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ":id").slice(0, 300),
    ...clientOf(req),
    ...row,
  });

/** Questions of every version of the form (newest first wins), so old answers still get a column. */
const formQuestions = async (formId) => {
  const versions = await FormVersion.findAll({ where: { form_id: formId, status: ["published", "retired"] }, order: [["version_number", "DESC"]] });
  const seen = new Map();
  for (const v of versions) for (const f of allFields(v.definition)) if (!seen.has(f.key)) seen.set(f.key, f);
  return [...seen.values()];
};

/** "2026-12-24" in Ethiopia time → the UTC moment that day starts. */
const startOfDay = (day) => new Date(`${day}T00:00:00+03:00`);

/**
 * WHERE for the list and the export.
 *   search      text in any answer or the reference number
 *   from, to    submitted on or after / on or before (dates, Ethiopia time)
 *   a.<key>     answer of a choice question equals this value (repeat for several)
 */
const whereOf = (formId, q, questions) => {
  const conds = [{ form_id: formId }];
  if (typeof q.search === "string" && q.search.trim()) {
    const digits = q.search.replace(/[\s-]/g, "");
    const terms = [likeContains(q.search.toLowerCase())];
    // 0911… also finds +251911…
    if (/^0\d{8,9}$/.test(digits)) terms.push(likeContains(`+251${digits.slice(1)}`));
    conds.push({ [Op.or]: terms.map((t) => ({ search_text: { [Op.like]: t } })) });
  }
  if (DAY.test(q.from || "")) conds.push({ submitted_at: { [Op.gte]: startOfDay(q.from) } });
  if (DAY.test(q.to || "")) conds.push({ submitted_at: { [Op.lt]: new Date(startOfDay(q.to).getTime() + 86400e3) } });
  const choice = new Map(questions.filter((f) => f.type === "select" || f.type === "checkboxes").map((f) => [f.key, f]));
  for (const [param, raw] of Object.entries(q)) {
    const key = param.startsWith("a.") ? param.slice(2) : null;
    if (!key || !KEY.test(key) || !choice.has(key)) continue;
    const values = [].concat(raw).filter((v) => typeof v === "string" && v).slice(0, 20);
    if (!values.length) continue;
    const f = choice.get(key);
    conds.push(
      f.type === "select"
        ? literal(`("Submission"."answers"->>${sequelize.escape(key)}) IN (${values.map((v) => sequelize.escape(v)).join(",")})`)
        : literal(`("Submission"."answers"->${sequelize.escape(key)}) ?| ARRAY[${values.map((v) => sequelize.escape(v)).join(",")}]::text[]`),
    );
  }
  return { [Op.and]: conds };
};

/** The id decides between responses sent at the same moment, so pages and Previous / Next never skip one. */
const NEWEST_FIRST = [["submitted_at", "DESC"], ["submission_id", "DESC"]];

/** ORDER BY: submitted (default newest first), reference, or an answer (sort=a.<key>). */
const orderOf = (q, questions) => {
  const dir = direction(q.order);
  const sort = typeof q.sort === "string" ? q.sort : "";
  if (sort === "reference_no") return [["reference_no", dir]];
  if (sort === "submitted_at") return [["submitted_at", dir], ["submission_id", dir]];
  if (sort.startsWith("a.")) {
    const f = questions.find((x) => x.key === sort.slice(2));
    if (f && f.type !== "file" && f.type !== "checkboxes") {
      const value = `("Submission"."answers"->>${sequelize.escape(f.key)})`;
      const expr = f.type === "number" ? `${value}::numeric` : `lower(${value})`;
      return [[literal(expr), dir], ...NEWEST_FIRST];
    }
  }
  return NEWEST_FIRST;
};

const loadForm = async (req, formId) => {
  if (!isUuid(formId || "")) throw err(400, "Choose a form.");
  const form = await Form.findByPk(formId);
  if (!form) throw err(404, "Form not found.");
  await assertFormAccess(req, form.form_id);
  return form;
};

/** GET /api/submissions?form_id=…&page&limit&search&from&to&a.<key>&sort&order */
const listSubmissions = async (req, res) => {
  try {
    const form = await loadForm(req, req.query.form_id);
    const questions = await formQuestions(form.form_id);
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const { count, rows } = await Submission.findAndCountAll({
      where: whereOf(form.form_id, req.query, questions),
      attributes: ["submission_id", "reference_no", "answers", "language", "submitted_at", [literal(`(SELECT COUNT(*)::int FROM submission_files sf WHERE sf.submission_id = "Submission"."submission_id")`), "file_count"]],
      order: orderOf(req.query, questions),
      limit,
      offset: (page - 1) * limit,
    });
    const ofForm = { form_id: form.form_id };
    const [all, last_at, files] = await Promise.all([
      Submission.count({ where: ofForm }),
      Submission.max("submitted_at", { where: ofForm }),
      SubmissionFile.findOne({
        attributes: [[literal("COUNT(*)"), "count"], [literal('COALESCE(SUM("SubmissionFile"."size_bytes"), 0)'), "bytes"]],
        include: [{ model: Submission, as: "submission", attributes: [], required: true, where: ofForm }],
        raw: true,
      }),
    ]);
    return res.status(200).json({
      success: true,
      data: {
        total: count,
        totalPages: Math.ceil(count / limit),
        currentPage: page,
        limit,
        results: rows,
        questions: questions.map((f) => ({ key: f.key, type: f.type, label: f.label, label_am: f.label_am, options: f.options, unit: f.unit, show_if: f.show_if })),
        // All the form's responses, whatever the filters
        totals: { all, last_at, files: { count: Number(files.count), bytes: Number(files.bytes) } },
      },
    });
  } catch (error) {
    return handleError(res, error, "Failed to fetch responses.");
  }
};

/** GET /api/submissions/:id — the answers with the questions of the version they were given to. */
const getSubmission = async (req, res) => {
  try {
    if (!isUuid(req.params.id)) return fail(res, 400, "Invalid id.");
    const s = await Submission.findByPk(req.params.id, {
      include: [
        { model: FormVersion, as: "version", attributes: ["version_id", "version_number", "definition"] },
        { model: Form, as: "form", attributes: ["form_id", "name", "name_am", "slug"] },
        { model: SubmissionFile, as: "files", attributes: ["file_id", "field_key", "original_name", "mime_type", "kind", "size_bytes", "created_at"] },
      ],
    });
    if (!s) return fail(res, 404, "Response not found.");
    await assertFormAccess(req, s.form_id, { message: "Response not found." });
    // The responses before and after this one in the table's default order (newest first), for quick reading
    // Compared inside the database: it keeps microseconds, a JavaScript date does not
    const beside = (sign) => ({
      [Op.and]: [
        { form_id: s.form_id },
        literal(`("Submission"."submitted_at", "Submission"."submission_id") ${sign} (SELECT t.submitted_at, t.submission_id FROM submissions t WHERE t.submission_id = ${sequelize.escape(s.submission_id)})`),
      ],
    });
    const newer = beside(">");
    const older = beside("<");
    const attributes = ["submission_id", "reference_no", "answers"];
    const [previous, next, before, total] = await Promise.all([
      Submission.findOne({ where: newer, order: [["submitted_at", "ASC"], ["submission_id", "ASC"]], attributes }),
      Submission.findOne({ where: older, order: NEWEST_FIRST, attributes }),
      Submission.count({ where: newer }),
      Submission.count({ where: { form_id: s.form_id } }),
    ]);
    const short = (r) => r && { submission_id: r.submission_id, name: respondentName(s.version.definition, r.answers) || r.reference_no };
    const { ip, user_agent, client_key, search_text, unique_value, ...rest } = s.toJSON();
    void client_key; void search_text; void unique_value;
    return res.status(200).json({ success: true, data: { ...rest, ip, user_agent, previous: short(previous), next: short(next), position: before + 1, total } });
  } catch (error) {
    return handleError(res, error, "Failed to fetch the response.");
  }
};

/** GET /api/submissions/files/:fileId — stream an applicant's document (logged). */
const downloadFile = async (req, res) => {
  try {
    if (!isUuid(req.params.fileId)) return fail(res, 404, "File not found.");
    const file = await SubmissionFile.findOne({ where: { file_id: req.params.fileId, submission_id: { [Op.ne]: null } }, include: [{ model: Submission, as: "submission", attributes: ["reference_no", "form_id"] }] });
    if (file && !(await canUseForm(req, file.submission.form_id))) return fail(res, 404, "File not found.");
    if (!file || !storage.exists(file.storage_key)) return fail(res, 404, "File not found.");
    const { mime, inline } = servedType(file.mime_type, file.original_name);
    const ascii = file.original_name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "'");
    res.set({
      "Content-Type": mime,
      "Content-Length": String(file.size_bytes),
      "Content-Disposition": `${inline && req.query.download !== "1" ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.original_name)}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      "Cache-Control": "private, no-store",
    });
    audit(req, { action: "submissions.file_download", entity_type: "submission_files", entity_id: file.file_id, entity_label: `${file.submission?.reference_no || ""} ${file.original_name}`.trim().slice(0, 300) });
    fs.createReadStream(storage.absolutePath(file.storage_key)).on("error", () => res.destroy()).pipe(res);
  } catch (error) {
    return handleError(res, error, "Failed to download the file.");
  }
};

const fmtTime = (d) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(d)).replace(",", "");

/** One answer as a cell. */
const cellOf = (f, v, files) => {
  if (f.type === "file") return files.filter((x) => x.field_key === f.key).map((x) => x.original_name).join("; ");
  if (v == null || v === "") return "";
  const label = (x) => (f.options || []).find((o) => o.value === x)?.label || x;
  if (f.type === "select") return label(v);
  if (f.type === "checkboxes") return [].concat(v).map(label).join("; ");
  if (f.type === "consent") return v === true ? "Yes" : "";
  if (f.type === "number") return Number(v);
  if (f.type === "phone") return String(v).replace(/^\+251/, "0");
  return String(v);
};

/** GET /api/submissions/export?form_id=… (same filters as the list) → .xlsx */
const exportSubmissions = async (req, res) => {
  try {
    const form = await loadForm(req, req.query.form_id);
    const questions = await formQuestions(form.form_id);
    const where = whereOf(form.form_id, req.query, questions);
    const total = await Submission.count({ where });
    if (total > MAX_EXPORT) return fail(res, 400, `Too many responses to export at once (${total}). Narrow the dates and export in parts.`);
    const rows = await Submission.findAll({
      where,
      order: orderOf(req.query, questions),
      include: [{ model: SubmissionFile, as: "files", attributes: ["field_key", "original_name"] }],
    });

    const wb = new ExcelJS.Workbook();
    wb.creator = process.env.APP_NAME || "Ministry of Mines Forms";
    wb.created = new Date();
    const ws = wb.addWorksheet("Responses", { views: [{ state: "frozen", ySplit: 1, xSplit: 1 }] });
    const shown = questions.filter((f) => f.type !== "consent");
    ws.columns = [
      { header: "No.", key: "_n", width: 6 },
      { header: "Reference", key: "_ref", width: 14 },
      { header: "Response details", key: "_open", width: 18 },
      { header: "Submitted (Ethiopia time)", key: "_at", width: 20 },
      ...shown.map((f) => ({ header: questionText(f), key: f.key, width: Math.min(45, Math.max(14, questionText(f).length + 2)) })),
      { header: "Language", key: "_lang", width: 10 },
    ];
    rows.forEach((s, i) => {
      const row = { _n: i + 1, _ref: s.reference_no, _open: responseLink(s.submission_id), _at: fmtTime(s.submitted_at), _lang: s.language === "am" ? "Amharic" : "English" };
      for (const f of shown) row[f.key] = cellOf(f, s.answers?.[f.key], s.files || []);
      ws.addRow(row).getCell("_open").font = { color: { argb: "FF0563C1" }, underline: true };
    });
    const head = ws.getRow(1);
    head.font = { bold: true, color: { argb: "FFFFFFFF" } };
    head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F4E79" } };
    head.alignment = { vertical: "middle", wrapText: true };
    head.height = 30;
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columns.length } };
    // Phone numbers stay text (a leading 0 is kept)
    for (const f of shown.filter((x) => x.type === "phone")) ws.getColumn(f.key).numFmt = "@";

    const day = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
    const base = (form.code || form.name).replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "responses";
    const name = `${base}-responses-${day}.xlsx`;
    res.set({
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    });
    audit(req, { action: "submissions.export", entity_type: "forms", entity_id: form.form_id, entity_label: form.name, message: `${rows.length} response${rows.length === 1 ? "" : "s"} exported to Excel.` });
    await wb.xlsx.write(res);
    return res.end();
  } catch (error) {
    if (res.headersSent) return res.destroy();
    return handleError(res, error, "Failed to export responses.");
  }
};

module.exports = { listSubmissions, getSubmission, downloadFile, exportSubmissions };
