/**
 * The public form page (no account): read the form, upload files, submit.
 *
 * Spam protection (no CAPTCHA): a rate limit per IP (routes), a hidden "website" field people
 * never fill (honeypot), and a minimum time between opening the form and sending it.
 */
const crypto = require("crypto");
const path = require("path");
const fsp = require("fs/promises");
const { Op } = require("sequelize");
const { validate: isUuid } = require("uuid");
const { sequelize, Form, FormVersion, Submission, SubmissionFile } = require("../../models");
const { allFields, questionText, maxFilesOf } = require("../../utils/formDefinition");
const { checkAnswers, uniqueValueOf, visibleStructure } = require("../../utils/formAnswers");
const { detectFile } = require("../../utils/fileContent");
const storage = require("../../services/fileStorage");
const { windowState, hasPublicPage } = require("../../services/formWindow");

const MIN_FILL_SECONDS = Math.max(0, Number(process.env.MIN_FILL_SECONDS ?? 5));
const MAX_FILES_PER_UPLOAD_TOKEN = 30;
const TOKEN = /^[A-Za-z0-9_-]{16,64}$/;

const fail = (res, status, message, extra) => res.status(status).json({ success: false, message, ...extra });
const err = (status, message, extra) => Object.assign(new Error(message), { status, extra });
const handleError = (res, error, fallback) => {
  if (error.status) return fail(res, error.status, error.message, error.extra);
  console.error(fallback, error);
  return fail(res, 500, fallback);
};

/** Messages for each state, in English and Amharic (the page shows the chosen language). */
const STATE_MESSAGES = {
  not_open_yet: { en: "This form has not opened yet.", am: "ቅጹ ገና አልተከፈተም።" },
  ended: { en: "This form has closed. Your answers were not sent.", am: "ቅጹ ተዘግቷል። መልሶችዎ አልተላኩም።" },
  closed: { en: "This form has closed. Your answers were not sent.", am: "ቅጹ ተዘግቷል። መልሶችዎ አልተላኩም።" },
  inactive: { en: "This form is not available.", am: "ይህ ቅጽ አይገኝም።" },
};

/** The form with its published version, by short ID (or its address from before short IDs); 404 when there is none. */
const loadPublic = async (param, transaction) => {
  const slug = typeof param === "string" ? param.toLowerCase() : param;
  if (typeof slug !== "string" || !/^[a-z0-9-]{1,80}$/.test(slug)) throw err(404, "Form not found.");
  const form = await Form.findOne({ where: { [Op.or]: [{ slug }, { legacy_slug: slug }] }, transaction });
  if (!form) throw err(404, "Form not found.");
  const version = await FormVersion.findOne({ where: { form_id: form.form_id, status: "published" }, transaction });
  if (!version) throw err(404, "Form not found.");
  return { form, version, state: windowState(form, true) };
};

/** Someone who had the page open when the form closed is told so (a new visit gets the closed page or "not found"). */
const assertOpen = (state) => {
  if (state === "open") return;
  const m = STATE_MESSAGES[state] || STATE_MESSAGES.closed;
  throw err(403, m.en, { state, message_am: m.am });
};

/** GET /api/public/forms/:slug */
const getPublicForm = async (req, res) => {
  try {
    const { form, version, state } = await loadPublic(req.params.slug);
    if (!hasPublicPage(form, state)) return fail(res, 404, "Form not found.");
    const open = state === "open";
    res.set("Cache-Control", "no-store");
    return res.status(200).json({
      success: true,
      data: {
        slug: form.slug,
        name: form.name,
        name_am: form.name_am,
        description: form.description,
        description_am: form.description_am,
        opens_at: form.opens_at,
        closes_at: form.closes_at,
        show_countdown: form.show_countdown,
        state,
        server_time: new Date().toISOString(),
        version_id: version.version_id,
        // The questions only while it is open
        definition: open ? version.definition : null,
      },
    });
  } catch (error) {
    return handleError(res, error, "Failed to load the form.");
  }
};

/** POST /api/public/forms/:slug/files  (multipart: file, field_key, upload_token) */
const uploadFile = async (req, res) => {
  const temp = req.file?.path;
  try {
    if (!req.file) return fail(res, 400, "Choose a file.");
    const { field_key, upload_token } = req.body || {};
    if (!TOKEN.test(upload_token || "")) return fail(res, 400, "Reload the page and try again.");
    const { form, version, state } = await loadPublic(req.params.slug);
    assertOpen(state);
    const field = allFields(version.definition).find((f) => f.key === field_key && f.type === "file");
    if (!field) return fail(res, 400, "This question does not take files.");

    const maxMb = field.max_size_mb || 5;
    if (req.file.size > maxMb * 1024 * 1024) return fail(res, 413, `The file is too large. The limit is ${maxMb} MB.`);
    const found = await detectFile(temp, req.file.originalname);
    const accept = field.accept || ["document"];
    // "document" here means PDF; office files are not offered to the public
    const allowed = found && accept.includes(found.kind) && (found.kind !== "document" || found.ext === "pdf") && (found.kind !== "image" || ["jpg", "png"].includes(found.ext));
    if (!allowed) {
      const types = [accept.includes("document") && "PDF", accept.includes("image") && "JPG, PNG"].filter(Boolean).join(", ");
      return fail(res, 415, `This file type is not accepted. Use ${types}.`);
    }

    const [forField, forToken] = await Promise.all([
      SubmissionFile.count({ where: { form_id: form.form_id, upload_token, field_key, submission_id: null } }),
      SubmissionFile.count({ where: { form_id: form.form_id, upload_token } }),
    ]);
    if (forField >= maxFilesOf(field)) return fail(res, 409, `At most ${maxFilesOf(field)} file${maxFilesOf(field) === 1 ? "" : "s"} for this question. Remove one first.`);
    if (forToken >= MAX_FILES_PER_UPLOAD_TOKEN) return fail(res, 429, "Too many files. Reload the page and try again.");

    const file_id = crypto.randomUUID();
    const key = path.posix.join("submissions", form.form_id, upload_token, `${file_id}.${found.ext}`);
    await storage.put(temp, key);
    const safeName = String(req.file.originalname || `file.${found.ext}`).replace(/[\u0000-\u001f\\/]/g, "_").slice(0, 200);
    const file = await SubmissionFile.create({
      file_id,
      form_id: form.form_id,
      field_key,
      upload_token,
      storage_key: key,
      original_name: safeName,
      mime_type: found.mime,
      kind: found.kind,
      size_bytes: req.file.size,
      ip: req.ip,
    });
    return res.status(201).json({
      success: true,
      data: { file_id: file.file_id, field_key, original_name: file.original_name, mime_type: file.mime_type, kind: file.kind, size_bytes: Number(file.size_bytes) },
    });
  } catch (error) {
    return handleError(res, error, "Failed to upload the file.");
  } finally {
    if (temp) await fsp.unlink(temp).catch(() => {});
  }
};

/** DELETE /api/public/forms/:slug/files/:fileId  (header X-Upload-Token) — only before submitting */
const removeFile = async (req, res) => {
  try {
    const token = req.get("x-upload-token") || "";
    if (!isUuid(req.params.fileId) || !TOKEN.test(token)) return fail(res, 404, "File not found.");
    const { form } = await loadPublic(req.params.slug);
    const file = await SubmissionFile.findOne({ where: { file_id: req.params.fileId, form_id: form.form_id, upload_token: token, submission_id: null } });
    if (!file) return fail(res, 404, "File not found.");
    await storage.remove(file.storage_key);
    await file.destroy();
    return res.status(200).json({ success: true, message: "File removed." });
  } catch (error) {
    return handleError(res, error, "Failed to remove the file.");
  }
};

/** Searchable text of the answers (with choice labels in both languages). */
const searchTextOf = (definition, clean, reference) => {
  const parts = [reference];
  for (const f of allFields(definition)) {
    const v = clean[f.key];
    if (v == null || f.type === "file" || f.type === "consent") continue;
    const labels = (vals) => vals.flatMap((x) => {
      const o = (f.options || []).find((op) => op.value === x);
      return o ? [o.value, o.label, o.label_am] : [x];
    });
    if (f.type === "select") parts.push(...labels([v]));
    else if (f.type === "checkboxes") parts.push(...labels(v));
    else if (f.type === "phone") parts.push(v, `0${String(v).replace(/^\+251/, "")}`);
    else parts.push(String(v));
  }
  return parts.filter(Boolean).join(" \u2022 ").toLowerCase().slice(0, 20000);
};

const nextReference = async (transaction) => {
  const [[row]] = await sequelize.query("SELECT nextval('submission_ref_seq') AS n", { transaction });
  return `MF-${String(row.n).padStart(6, "0")}`;
};

/** POST /api/public/forms/:slug/submissions  { answers, upload_token, client_key, started_at, language, website } */
const submit = async (req, res) => {
  const body = req.body || {};
  try {
    // Honeypot: a hidden field that only robots fill in
    if (typeof body.website === "string" && body.website.trim()) return fail(res, 400, "The form could not be sent.");
    const started = Number(body.started_at);
    if (MIN_FILL_SECONDS && (!Number.isFinite(started) || Date.now() - started < MIN_FILL_SECONDS * 1000)) {
      return fail(res, 400, "Please check your answers, then send again.");
    }
    if (!body.answers || typeof body.answers !== "object" || Array.isArray(body.answers)) return fail(res, 400, "Answers are missing.");
    const uploadToken = TOKEN.test(body.upload_token || "") ? body.upload_token : null;
    const clientKey = TOKEN.test(body.client_key || "") ? body.client_key : null;

    const { form, version, state } = await loadPublic(req.params.slug);

    // A second tap on "Send" returns the first response, also when the form has closed since
    if (clientKey) {
      const again = await Submission.findOne({ where: { form_id: form.form_id, client_key: clientKey } });
      if (again) return res.status(200).json({ success: true, data: successData(form, again) });
    }
    assertOpen(state);

    const def = version.definition;
    if (body.version_id && body.version_id !== version.version_id) {
      return fail(res, 409, "The form was updated. Reload the page; your answers are kept.", { reload: true });
    }
    const { problems, clean } = checkAnswers(def, body.answers);

    // Files: each one must be this browser's upload for that question
    const fileFields = visibleStructure(def, body.answers).flatMap((s) => s.fields).filter((f) => f.type === "file" && clean[f.key]);
    const wantedIds = fileFields.flatMap((f) => clean[f.key]);
    const files = wantedIds.length && uploadToken
      ? await SubmissionFile.findAll({ where: { file_id: wantedIds.filter(isUuid), form_id: form.form_id, upload_token: uploadToken, submission_id: null } })
      : [];
    for (const f of fileFields) {
      const mine = files.filter((x) => x.field_key === f.key && clean[f.key].includes(x.file_id));
      if (mine.length !== clean[f.key].length) problems.push({ key: f.key, label: questionText(f), problem: "Upload the file again." });
    }
    // Checked first: someone who already answered should hear that before anything else
    // One response per phone number (or whichever question the form names)
    let uniqueValue = null;
    if (form.unique_field_key) {
      const uf = allFields(def).find((f) => f.key === form.unique_field_key);
      uniqueValue = uf ? uniqueValueOf(uf, clean[uf.key]) : null;
      if (uniqueValue && (await Submission.count({ where: { form_id: form.form_id, unique_value: uniqueValue } }))) {
        return fail(res, 409, duplicateMessage(uf).en, { message_am: duplicateMessage(uf).am, problems: [{ key: uf.key, label: questionText(uf), problem: duplicateMessage(uf).en }] });
      }
    }
    if (problems.length) return fail(res, 400, "Please correct the answers marked in red.", { problems });


    const t = await sequelize.transaction();
    let created;
    try {
      const reference_no = await nextReference(t);
      created = await Submission.create(
        {
          form_id: form.form_id,
          version_id: version.version_id,
          reference_no,
          answers: clean,
          unique_value: uniqueValue,
          search_text: searchTextOf(def, clean, reference_no),
          client_key: clientKey,
          ip: String(req.ip || "").slice(0, 64),
          user_agent: String(req.get("user-agent") || "").slice(0, 400),
          language: body.language === "am" ? "am" : "en",
          submitted_at: new Date(),
        },
        { transaction: t },
      );
      if (files.length) {
        await SubmissionFile.update({ submission_id: created.submission_id }, { where: { file_id: files.map((f) => f.file_id) }, transaction: t });
      }
      await t.commit();
    } catch (e) {
      if (!t.finished) await t.rollback();
      if (e.name === "SequelizeUniqueConstraintError") {
        const c = e.parent?.constraint || "";
        if (c.includes("unique_value")) {
          const uf = allFields(def).find((f) => f.key === form.unique_field_key);
          return fail(res, 409, duplicateMessage(uf).en, { message_am: duplicateMessage(uf).am });
        }
        if (c.includes("client_key")) {
          const again = await Submission.findOne({ where: { form_id: form.form_id, client_key: clientKey } });
          if (again) return res.status(200).json({ success: true, data: successData(form, again) });
        }
      }
      throw e;
    }
    return res.status(201).json({ success: true, data: successData(form, created) });
  } catch (error) {
    return handleError(res, error, "The form could not be sent. Please try again.");
  }
};

const duplicateMessage = (field) =>
  field?.type === "phone"
    ? { en: "This form was already sent with this phone number.", am: "በዚህ ስልክ ቁጥር ይህ ቅጽ አስቀድሞ ተልኳል።" }
    : field?.type === "email"
      ? { en: "This form was already sent with this email address.", am: "በዚህ ኢሜይል ይህ ቅጽ አስቀድሞ ተልኳል።" }
      : { en: `This form was already sent with the same answer to "${questionText(field)}".`, am: "በዚህ መረጃ ይህ ቅጽ አስቀድሞ ተልኳል።" };

const successData = (form, s) => ({
  reference_no: s.reference_no,
  submitted_at: s.submitted_at,
  success_message: form.success_message,
  success_message_am: form.success_message_am,
});

/** Delete uploads that were never submitted (run every hour). */
const cleanUnattachedFiles = async (olderThanHours = 6) => {
  const old = await SubmissionFile.findAll({ where: { submission_id: null, created_at: { [Op.lt]: new Date(Date.now() - olderThanHours * 3600 * 1000) } }, limit: 500 });
  for (const f of old) {
    await storage.remove(f.storage_key).catch(() => {});
    await f.destroy();
  }
  return old.length;
};

module.exports = { getPublicForm, uploadFile, removeFile, submit, cleanUnattachedFiles };
