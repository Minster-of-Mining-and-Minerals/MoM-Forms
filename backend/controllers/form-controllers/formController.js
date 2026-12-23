/**
 * Forms (admin). Adapted from the inspection system's checklist controller:
 * versions (draft → published → retired) as before; sectors, sharing, copies and license
 * assignments removed; opening dates, the public link and the duplicate rule added.
 */
const { Op } = require("sequelize");
const { validate: isUuid } = require("uuid");
const { sequelize, Form, FormVersion, Submission, SubmissionFile } = require("../../models");
const storage = require("../../services/fileStorage");
const { validateDefinition, summarizeDefinition, emptyDefinition, allFields } = require("../../utils/formDefinition");
const { likeContains, escapeLike } = require("../../utils/search");
const { freeShortId } = require("../../utils/shortId");
const { windowState } = require("../../services/formWindow");
const { fillDays } = require("../../utils/dailyCounts");
const { SYSTEM_TIMEZONE } = require("../../utils/dateTime");

const CHART_DAYS = 14;

const fail = (res, status, message, extra) => res.status(status).json({ success: false, message, ...extra });
const err = (status, message, extra) => Object.assign(new Error(message), { status, extra });

const handleError = (res, error, fallback) => {
  if (error.status) return fail(res, error.status, error.message, error.extra);
  if (error.name === "SequelizeForeignKeyConstraintError") return fail(res, 409, "This form has responses, so it can't be deleted. Deactivate it instead.");
  if (error.name === "SequelizeUniqueConstraintError") {
    const c = error.parent?.constraint || "";
    if (c.includes("slug")) return fail(res, 409, "Another form already uses this link.");
    return fail(res, 409, "This already exists.");
  }
  console.error(fallback, error);
  return fail(res, 500, fallback);
};

const VERSION_META = ["version_id", "form_id", "version_number", "status", "change_note", "published_at", "published_by", "created_at", "updated_at"];
const versionMeta = (v) => Object.fromEntries(VERSION_META.map((k) => [k, v[k]]));

/** A new form's public address: a 5-character ID no form uses (nor used before). */
const newSlug = () => freeShortId(async (id) => (await Form.count({ where: { [Op.or]: [{ slug: id }, { legacy_slug: id }] } })) > 0);

const findForm = async (id, transaction) => {
  if (!isUuid(id)) throw err(400, "Invalid form id.");
  const form = await Form.findByPk(id, { transaction });
  if (!form) throw err(404, "Form not found.");
  return form;
};

const loadForm = async (id, transaction) => {
  const form = await findForm(id, transaction);
  const versions = await FormVersion.findAll({ where: { form_id: id }, order: [["version_number", "DESC"]], transaction });
  const published = versions.find((v) => v.status === "published") || null;
  const draft = versions.find((v) => v.status === "draft") || null;
  const pick = (v) => (v ? { ...versionMeta(v), definition: v.definition, summary: summarizeDefinition(v.definition) } : null);
  const submission_count = await Submission.count({ where: { form_id: id }, transaction });
  return {
    ...form.toJSON(),
    state: windowState(form, !!published),
    submission_count,
    published: published ? { ...pick(published), submission_count: await Submission.count({ where: { version_id: published.version_id }, transaction }) } : null,
    draft: pick(draft),
    versions: versions.map((v) => ({ ...versionMeta(v), summary: summarizeDefinition(v.definition) })),
  };
};

/* =================== Forms =================== */
const getForms = async (req, res) => {
  try {
    const conds = [];
    if (req.query.is_active === "true" || req.query.is_active === "false") conds.push({ is_active: req.query.is_active === "true" });
    if (req.query.search?.trim()) {
      const term = likeContains(req.query.search);
      conds.push({ [Op.or]: [{ name: { [Op.iLike]: term } }, { name_am: { [Op.iLike]: term } }, { code: { [Op.iLike]: term } }] });
    }
    const forms = await Form.findAll({ where: { [Op.and]: conds }, order: [["created_at", "DESC"]] });
    const ids = forms.map((f) => f.form_id);
    const [current, counts] = ids.length
      ? await Promise.all([
          FormVersion.findAll({ where: { form_id: ids, status: ["published", "draft"] } }),
          Submission.findAll({ where: { form_id: ids }, attributes: ["form_id", [sequelize.fn("COUNT", sequelize.col("submission_id")), "n"]], group: ["form_id"], raw: true }),
        ])
      : [[], []];
    const countOf = new Map(counts.map((c) => [c.form_id, Number(c.n)]));
    const data = forms.map((f) => {
      const mine = current.filter((v) => v.form_id === f.form_id);
      const pub = mine.find((v) => v.status === "published");
      const draft = mine.find((v) => v.status === "draft");
      return {
        ...f.toJSON(),
        state: windowState(f, !!pub),
        submission_count: countOf.get(f.form_id) || 0,
        published: pub ? { version_id: pub.version_id, version_number: pub.version_number, published_at: pub.published_at, summary: summarizeDefinition(pub.definition) } : null,
        draft: draft ? { version_id: draft.version_id, version_number: draft.version_number, updated_at: draft.updated_at, summary: summarizeDefinition(draft.definition) } : null,
      };
    });
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return handleError(res, error, "Failed to fetch forms.");
  }
};

const getFormById = async (req, res) => {
  try {
    return res.status(200).json({ success: true, data: await loadForm(req.params.id) });
  } catch (error) {
    return handleError(res, error, "Failed to fetch the form.");
  }
};

/** Responses on each of 14 days (Ethiopia time): up to today while the form is open, otherwise up to its last response. */
const getDailyResponses = async (req, res) => {
  try {
    const form = await findForm(req.params.id);
    const hasPublished = (await FormVersion.count({ where: { form_id: form.form_id, status: "published" } })) > 0;
    const rows = await sequelize.query(
      `SELECT to_char(submitted_at AT TIME ZONE :tz, 'YYYY-MM-DD') AS day, COUNT(*)::int AS n
         FROM submissions WHERE form_id = :id GROUP BY 1 ORDER BY 1 DESC LIMIT ${CHART_DAYS}`,
      { replacements: { tz: SYSTEM_TIMEZONE, id: form.form_id }, type: sequelize.QueryTypes.SELECT },
    );
    if (!rows.length) return res.status(200).json({ success: true, data: [] });
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: SYSTEM_TIMEZONE }).format(new Date());
    const last = windowState(form, hasPublished) === "open" ? today : rows[0].day;
    return res.status(200).json({ success: true, data: fillDays(new Map(rows.map((r) => [r.day, r.n])), last, CHART_DAYS) });
  } catch (error) {
    return handleError(res, error, "Failed to count the responses.");
  }
};

const getFormVersion = async (req, res) => {
  try {
    if (!isUuid(req.params.versionId)) return fail(res, 400, "Invalid version id.");
    const form = await findForm(req.params.id);
    const version = await FormVersion.findOne({ where: { version_id: req.params.versionId, form_id: form.form_id } });
    if (!version) return fail(res, 404, "Version not found.");
    return res.status(200).json({ success: true, data: { ...version.toJSON(), summary: summarizeDefinition(version.definition) } });
  } catch (error) {
    return handleError(res, error, "Failed to fetch version.");
  }
};

/** Another form with the same name. */
const nameClash = async (name, exceptId) => {
  const tidy = (s) => String(s || "").replace(/\s+/g, " ").trim();
  if (!tidy(name)) return null;
  const other = await Form.findOne({ where: { name: { [Op.iLike]: escapeLike(tidy(name)) }, ...(exceptId && { form_id: { [Op.ne]: exceptId } }) } });
  return other ? `A form called "${other.name}" already exists.` : null;
};

/** The settings an admin can change (dates are checked here: closing after opening). */
const settingsFrom = (body, current = {}) => {
  const out = {};
  for (const k of ["name_am", "description", "description_am", "success_message", "success_message_am"]) {
    if (body[k] !== undefined) out[k] = body[k]?.trim() || null;
  }
  if (body.name !== undefined) out.name = body.name.trim().replace(/\s+/g, " ");
  if (body.code !== undefined) out.code = body.code?.trim().toUpperCase() || null;
  if (body.is_active !== undefined) out.is_active = body.is_active;
  if (body.accepting !== undefined) out.accepting = body.accepting;
  if (body.show_countdown !== undefined) out.show_countdown = body.show_countdown;
  if (body.opens_at !== undefined) out.opens_at = body.opens_at || null;
  if (body.closes_at !== undefined) out.closes_at = body.closes_at || null;
  if (body.unique_field_key !== undefined) out.unique_field_key = body.unique_field_key || null;
  const opens = out.opens_at !== undefined ? out.opens_at : current.opens_at;
  const closes = out.closes_at !== undefined ? out.closes_at : current.closes_at;
  if (opens && closes && new Date(closes) <= new Date(opens)) throw err(400, "The closing time must be after the opening time.");
  return out;
};

/** New form with an empty draft (version 1). */
const createForm = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const clash = await nameClash(req.body.name);
    if (clash) throw err(409, clash);
    const form = await Form.create(
      { ...settingsFrom(req.body), slug: await newSlug(), created_by: req.user.user_id },
      { transaction: t },
    );
    await FormVersion.create(
      { form_id: form.form_id, version_number: 1, status: "draft", definition: emptyDefinition(), created_by: req.user.user_id },
      { transaction: t },
    );
    await t.commit();
    return res.status(201).json({ success: true, message: "Form created.", data: await loadForm(form.form_id) });
  } catch (error) {
    if (!t.finished) await t.rollback();
    return handleError(res, error, "Failed to create the form.");
  }
};

const updateForm = async (req, res) => {
  try {
    const form = await findForm(req.params.id);
    if (req.body.name !== undefined) {
      const clash = await nameClash(req.body.name, form.form_id);
      if (clash) return fail(res, 409, clash);
    }
    const changes = settingsFrom(req.body, form);
    // The duplicate rule must name a question of the published (or draft) form
    if (changes.unique_field_key) {
      const versions = await FormVersion.findAll({ where: { form_id: form.form_id, status: ["published", "draft"] } });
      const keys = new Set(versions.flatMap((v) => allFields(v.definition).map((f) => f.key)));
      if (!keys.has(changes.unique_field_key)) return fail(res, 400, "Choose a question of this form for the duplicate check.");
      // Turning it on later must not clash with responses already saved
      if (changes.unique_field_key !== form.unique_field_key && (await Submission.count({ where: { form_id: form.form_id } }))) {
        return fail(res, 409, "This form already has responses, so the duplicate check can't be changed.");
      }
    }
    await form.update(changes);
    return res.status(200).json({ success: true, message: "Form updated.", data: await loadForm(form.form_id) });
  } catch (error) {
    return handleError(res, error, "Failed to update the form.");
  }
};

/** Delete a form nobody answered. */
const deleteForm = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const form = await findForm(req.params.id, t);
    if (await Submission.count({ where: { form_id: form.form_id }, transaction: t })) throw err(409, "This form has responses, so it can't be deleted. Close or deactivate it instead.");
    // Uploads someone started but never sent
    const leftovers = await SubmissionFile.findAll({ where: { form_id: form.form_id, submission_id: null }, transaction: t });
    await SubmissionFile.destroy({ where: { form_id: form.form_id, submission_id: null }, transaction: t });
    await FormVersion.destroy({ where: { form_id: form.form_id }, transaction: t });
    await form.destroy({ transaction: t });
    await t.commit();
    for (const f of leftovers) await storage.remove(f.storage_key).catch(() => {});
    return res.status(200).json({ success: true, message: "Form deleted." });
  } catch (error) {
    if (!t.finished) await t.rollback();
    return handleError(res, error, "Failed to delete the form.");
  }
};

const createDraft = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const form = await findForm(req.params.id, t);
    const existing = await FormVersion.findOne({ where: { form_id: form.form_id, status: "draft" }, transaction: t });
    if (existing) throw err(409, "This form already has a draft. Continue editing it, or discard it first.");
    const published = await FormVersion.findOne({ where: { form_id: form.form_id, status: "published" }, transaction: t });
    const last = (await FormVersion.max("version_number", { where: { form_id: form.form_id }, transaction: t })) || 0;
    await FormVersion.create(
      { form_id: form.form_id, version_number: last + 1, status: "draft", definition: published ? published.definition : emptyDefinition(), created_by: req.user.user_id },
      { transaction: t },
    );
    await t.commit();
    return res.status(201).json({ success: true, message: `Draft version ${last + 1} started.`, data: await loadForm(form.form_id) });
  } catch (error) {
    if (!t.finished) await t.rollback();
    return handleError(res, error, "Failed to start a draft.");
  }
};

/** Save the draft's questions (checked, but it may still be incomplete). */
const saveDraft = async (req, res) => {
  try {
    const form = await findForm(req.params.id);
    const draft = await FormVersion.findOne({ where: { form_id: form.form_id, status: "draft" } });
    if (!draft) return fail(res, 409, "There is no draft to save. Start a new draft first.");
    const { value, errors } = validateDefinition(req.body.definition);
    if (errors.length) return fail(res, 400, "The form has problems that need fixing before it can be saved.", { errors });
    await draft.update({ definition: value, ...(req.body.change_note !== undefined && { change_note: req.body.change_note?.trim() || null }) });
    return res.status(200).json({ success: true, message: "Draft saved.", data: await loadForm(form.form_id) });
  } catch (error) {
    return handleError(res, error, "Failed to save the draft.");
  }
};

const discardDraft = async (req, res) => {
  try {
    const form = await findForm(req.params.id);
    const draft = await FormVersion.findOne({ where: { form_id: form.form_id, status: "draft" } });
    if (!draft) return fail(res, 404, "There is no draft.");
    const others = await FormVersion.count({ where: { form_id: form.form_id, status: { [Op.ne]: "draft" } } });
    if (!others) return fail(res, 400, "This is the form's only version. Edit it instead, or delete the form.");
    await draft.destroy();
    return res.status(200).json({ success: true, message: "Draft discarded.", data: await loadForm(form.form_id) });
  } catch (error) {
    return handleError(res, error, "Failed to discard the draft.");
  }
};

/** The draft becomes the current version; the previous current version is retired. */
const publishDraft = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const form = await findForm(req.params.id, t);
    const draft = await FormVersion.findOne({ where: { form_id: form.form_id, status: "draft" }, transaction: t });
    if (!draft) throw err(409, "There is no draft to publish.");
    const { value, errors } = validateDefinition(draft.definition, { forPublish: true });
    if (errors.length) throw err(400, "The draft can't be published yet.", { errors });
    // The duplicate rule must still point to a question
    if (form.unique_field_key && !allFields(value).some((f) => f.key === form.unique_field_key)) {
      throw err(400, `The duplicate check uses the question "${form.unique_field_key}", which is no longer in the form. Change the duplicate check first.`);
    }

    await FormVersion.update({ status: "retired" }, { where: { form_id: form.form_id, status: "published" }, transaction: t });
    await draft.update(
      {
        status: "published",
        definition: value,
        published_at: new Date(),
        published_by: req.user.user_id,
        ...(req.body?.change_note !== undefined && { change_note: req.body.change_note?.trim() || null }),
      },
      { transaction: t },
    );
    await t.commit();
    return res.status(200).json({ success: true, message: `Version ${draft.version_number} published.`, data: await loadForm(form.form_id) });
  } catch (error) {
    if (!t.finished) await t.rollback();
    return handleError(res, error, "Failed to publish.");
  }
};

module.exports = {
  getForms,
  getFormById,
  getDailyResponses,
  getFormVersion,
  createForm,
  updateForm,
  deleteForm,
  createDraft,
  saveDraft,
  discardDraft,
  publishDraft,
};
