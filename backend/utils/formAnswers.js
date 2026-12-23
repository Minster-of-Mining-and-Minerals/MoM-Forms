/**
 * Answers to a form version: which questions apply, what is missing or wrong, and the cleaned answers.
 * Same rules as the frontend (features/forms/component/formLogic.ts), checked again on submit.
 * (Adapted from the inspection system: scoring and license types removed; email, phone, consent added.)
 *
 * Answers are keyed by question key:
 *   text / long_text / email / date / select   string
 *   phone        string, saved as +2519XXXXXXXX
 *   number       number (0 is an answer)
 *   checkboxes   [values]
 *   consent      true
 *   file         [file_id]
 */
const { parsePhoneNumberFromString } = require("libphonenumber-js");
const { questionText, maxFilesOf } = require("./formDefinition");

const answerValue = (answers, key) => {
  const a = answers?.[key];
  return typeof a === "string" ? a : undefined;
};
const conditionMet = (cond, answers) => !cond || cond.in.includes(answerValue(answers, cond.field) ?? "\u0000");

/** Sections and questions shown for these answers. */
const visibleStructure = (def, answers) =>
  (def.sections || [])
    .filter((s) => conditionMet(s.show_if, answers))
    .map((s) => ({ section: s, fields: (s.fields || []).filter((f) => conditionMet(f.show_if, answers)) }));

const isEmpty = (v) => v == null || v === false || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && v.length === 0);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** "0911 22 33 44", "+251911223344", "251911223344" → "+251911223344"; null when not a valid number. */
const normalizePhone = (value) => {
  const raw = String(value ?? "").replace(/[\s\-().]/g, "");
  if (!raw) return null;
  const p = parsePhoneNumberFromString(raw, "ET");
  return p && p.isValid() ? p.number : null;
};

/** Lower-case, trimmed email. */
const normalizeEmail = (value) => String(value ?? "").trim().toLowerCase();

/**
 * Check the answers against the form.
 * @returns {{ problems: { key: string, label: string, problem: string }[], clean: object }}
 *   clean: only the answers of questions that are shown, in their saved form
 */
const checkAnswers = (def, answers = {}) => {
  const problems = [];
  const clean = {};
  const add = (f, problem) => problems.push({ key: f.key, label: questionText(f), problem });
  for (const { fields } of visibleStructure(def, answers)) {
    for (const f of fields) {
      const a = answers[f.key];
      if (isEmpty(a)) {
        if (f.required) add(f, f.type === "consent" ? "You must agree to continue." : f.type === "file" ? "Add the file." : "This answer is required.");
        continue;
      }
      switch (f.type) {
        case "text":
        case "long_text": {
          if (typeof a !== "string") add(f, "Write an answer.");
          else if (a.trim().length > (f.max_length || (f.type === "text" ? 300 : 5000))) add(f, "The answer is too long.");
          else clean[f.key] = a.trim();
          break;
        }
        case "email": {
          const e = normalizeEmail(a);
          if (!EMAIL.test(e) || e.length > 200) add(f, "Enter a valid email address.");
          else clean[f.key] = e;
          break;
        }
        case "phone": {
          const p = normalizePhone(a);
          if (!p) add(f, "Enter a valid phone number, e.g. 0911 223344.");
          else clean[f.key] = p;
          break;
        }
        case "date": {
          if (typeof a !== "string" || !DATE.test(a) || Number.isNaN(Date.parse(a))) add(f, "Enter a valid date.");
          else clean[f.key] = a;
          break;
        }
        case "number": {
          const n = typeof a === "number" ? a : typeof a === "string" ? Number(a.trim()) : NaN;
          if (!Number.isFinite(n)) add(f, "Enter a number.");
          else if (f.integer && !Number.isInteger(n)) add(f, "Enter a whole number.");
          else if (f.min != null && n < f.min) add(f, `Must be at least ${f.min}.`);
          else if (f.max != null && n > f.max) add(f, `Must be at most ${f.max}.`);
          else clean[f.key] = n;
          break;
        }
        case "select": {
          if (!(f.options || []).some((o) => o.value === a)) add(f, "Choose one of the listed answers.");
          else clean[f.key] = a;
          break;
        }
        case "checkboxes": {
          if (!Array.isArray(a) || a.some((v) => !(f.options || []).some((o) => o.value === v))) add(f, "Choose from the listed answers.");
          else clean[f.key] = [...new Set(a)];
          break;
        }
        case "consent": {
          if (a !== true) add(f, "You must agree to continue.");
          else clean[f.key] = true;
          break;
        }
        case "file": {
          const ids = Array.isArray(a) ? a.filter((x) => typeof x === "string") : [];
          if (ids.length !== (Array.isArray(a) ? a.length : -1)) add(f, "Upload the file again.");
          else if (ids.length > maxFilesOf(f)) add(f, `At most ${maxFilesOf(f)} file${maxFilesOf(f) === 1 ? "" : "s"}.`);
          else clean[f.key] = [...new Set(ids)];
          break;
        }
        default:
          break;
      }
    }
  }
  return { problems, clean };
};

/** The value a duplicate check compares (phone/email normalized, other text lower-case). */
const uniqueValueOf = (field, value) => {
  if (value == null || value === "") return null;
  if (field?.type === "phone") return normalizePhone(value);
  if (field?.type === "email") return normalizeEmail(value);
  return String(value).trim().toLowerCase().slice(0, 200);
};

module.exports = { visibleStructure, checkAnswers, normalizePhone, normalizeEmail, uniqueValueOf };
