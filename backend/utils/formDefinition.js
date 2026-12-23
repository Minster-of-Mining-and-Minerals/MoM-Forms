/**
 * Format of a form version's `definition` (JSON) and its validation.
 * (Adapted from the inspection system's form generator: inspection-only types and options removed.)
 *
 * {
 *   sections: [
 *     { key, number?, title, title_am?, description?, description_am?,
 *       show_if?: { field: "<field key>", in: ["<value>", …] },   // only when an earlier answer is one of these
 *       fields: [
 *         { key, type, label, label_am?, help?, help_am?, required?, show_if?, ...type options }
 *       ] }
 *   ]
 * }
 *
 * Field types and their options
 *   text        max_length?
 *   long_text   max_length?
 *   number      unit?, min?, max?, integer?
 *   date
 *   email
 *   phone       (Ethiopian numbers are written as 09… / 07… or +251…)
 *   select      options: [{ value, label, label_am? }], display?: "buttons" | "dropdown"
 *   checkboxes  options: [{ value, label, label_am? }]
 *   consent     text, text_am  (the statement the applicant agrees to; must be ticked when required)
 *   file        accept?: ["image" | "document"] (default document), max_files?, max_size_mb? (per file)
 */
const Joi = require("joi");

const FIELD_TYPES = ["text", "long_text", "number", "date", "email", "phone", "select", "checkboxes", "consent", "file"];
const CHOICE_TYPES = ["select"]; // can be used in show_if

/** Kinds of file a question can take, and the largest size an admin may allow per file. */
const FILE_KINDS = ["image", "document"];
const MAX_FILE_MB = Math.max(1, Math.min(50, Number(process.env.MAX_UPLOAD_MB) || 10));
const MAX_FILES = 10;
const maxFilesOf = (field) => Math.min(MAX_FILES, Math.max(1, Number(field?.max_files) || 1));

const KEY = Joi.string()
  .pattern(/^[a-z][a-z0-9_]{0,59}$/)
  .required()
  .messages({ "string.pattern.base": "Keys use lower-case letters, numbers and _ (e.g. full_name)." });
const text = (max = 500) => Joi.string().trim().max(max);
const optionList = Joi.array()
  .items(Joi.object({ value: text(80).required(), label: text(300).required(), label_am: text(300).allow("", null) }))
  .min(1);
const showIf = Joi.object({ field: KEY, in: Joi.array().items(text(80)).min(1).required() });
const only = (types, schema) => Joi.when("type", { is: Joi.valid(...[].concat(types)), then: schema, otherwise: Joi.forbidden() });

const fieldSchema = Joi.object({
  key: KEY,
  type: Joi.string().valid(...FIELD_TYPES).required(),
  label: text(1000).allow("", null),
  label_am: text(1000).allow("", null),
  help: text(2000).allow("", null),
  help_am: text(2000).allow("", null),
  required: Joi.boolean().default(false),
  show_if: showIf,
  // type options
  max_length: only(["text", "long_text"], Joi.number().integer().min(1).max(5000)),
  unit: only("number", text(40).allow("", null)),
  min: only("number", Joi.number()),
  max: only("number", Joi.number()),
  integer: only("number", Joi.boolean()),
  options: only(["select", "checkboxes"], optionList.required()),
  display: only("select", Joi.string().valid("buttons", "dropdown").default("buttons")),
  text: only("consent", text(4000).allow("", null)),
  text_am: only("consent", text(4000).allow("", null)),
  accept: only("file", Joi.array().items(Joi.string().valid(...FILE_KINDS)).min(1).unique().default(["document"])),
  max_files: only("file", Joi.number().integer().min(1).max(MAX_FILES).default(1)),
  max_size_mb: only("file", Joi.number().min(1).max(MAX_FILE_MB).default(Math.min(5, MAX_FILE_MB))),
});

const sectionSchema = Joi.object({
  key: KEY,
  number: text(20).allow("", null),
  title: text(500).required(),
  title_am: text(500).allow("", null),
  description: text(4000).allow("", null),
  description_am: text(4000).allow("", null),
  show_if: showIf,
  fields: Joi.array().items(fieldSchema).default([]),
});

const definitionSchema = Joi.object({
  sections: Joi.array().items(sectionSchema).default([]),
});

/**
 * @param {object} definition
 * @param {{ forPublish?: boolean }} options  publishing also requires at least one question
 * @returns {{ value?: object, errors: string[] }}
 */
const validateDefinition = (definition, { forPublish = false } = {}) => {
  const { error, value } = definitionSchema.validate(definition, { abortEarly: false, stripUnknown: true });
  if (error) {
    return { errors: [...new Set(error.details.map((d) => `${d.path.join(" › ")}: ${d.message.replace(/^"[^"]*" /, "")}`))].slice(0, 20) };
  }
  const errors = [];

  // Keys unique across the whole form; show_if must point to an earlier choice question
  const seen = new Map(); // key -> field
  const sectionKeys = new Set();
  const checkShowIf = (where, cond) => {
    if (!cond) return;
    const target = seen.get(cond.field);
    if (!target) return errors.push(`${where}: "show if" refers to "${cond.field}", which is not an earlier question.`);
    if (!CHOICE_TYPES.includes(target.type)) return errors.push(`${where}: "show if" must refer to a choice question.`);
    const allowed = target.options.map((o) => o.value);
    const bad = cond.in.filter((v) => !allowed.includes(v));
    if (bad.length) errors.push(`${where}: "show if" uses unknown answer(s) ${bad.join(", ")}.`);
  };

  for (const s of value.sections) {
    if (sectionKeys.has(s.key)) errors.push(`Section "${s.title}": key "${s.key}" is used twice.`);
    sectionKeys.add(s.key);
    checkShowIf(`Section "${s.title}"`, s.show_if);
    for (const f of s.fields) {
      const where = `Section "${s.title}" › "${questionText(f).slice(0, 60)}"`;
      if (!f.label_am?.trim() && !f.label?.trim()) errors.push(`Section "${s.title}": a question has no text.`);
      if (seen.has(f.key)) errors.push(`${where}: key "${f.key}" is already used by another question.`);
      checkShowIf(where, f.show_if);
      if (f.type === "number" && f.min != null && f.max != null && f.min > f.max) errors.push(`${where}: minimum is above maximum.`);
      if (f.type === "consent" && !f.text?.trim() && !f.text_am?.trim()) errors.push(`${where}: write the statement the applicant agrees to.`);
      if (f.options) {
        const vals = f.options.map((o) => o.value);
        if (new Set(vals).size !== vals.length) errors.push(`${where}: each choice needs a different value.`);
      }
      seen.set(f.key, f);
    }
  }

  if (forPublish) {
    if (!value.sections.length) errors.push("Add at least one section before publishing.");
    if (!value.sections.some((s) => s.fields.length)) errors.push("Add at least one question before publishing.");
    for (const s of value.sections) if (!s.fields.length) errors.push(`Section "${s.title}" has no questions.`);
  }

  return errors.length ? { errors } : { value, errors: [] };
};

/** Quick counts for lists. */
const summarizeDefinition = (definition) => {
  const sections = definition?.sections || [];
  const fields = sections.flatMap((s) => s.fields || []);
  return { sections: sections.length, questions: fields.length, file_questions: fields.filter((f) => f.type === "file").length };
};

/** A question's text for messages: English, or Amharic when there is no English. */
const questionText = (f) => (f?.label?.trim() || f?.label_am?.trim() || f?.key || "");

/** All questions of a definition, in order. */
const allFields = (definition) => (definition?.sections || []).flatMap((s) => s.fields || []);

/** A new, empty definition. */
const emptyDefinition = () => ({ sections: [] });

module.exports = {
  FIELD_TYPES,
  FILE_KINDS,
  MAX_FILE_MB,
  MAX_FILES,
  maxFilesOf,
  validateDefinition,
  summarizeDefinition,
  questionText,
  allFields,
  emptyDefinition,
};
