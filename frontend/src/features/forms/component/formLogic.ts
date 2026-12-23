import type { FormDefinition, FormField, FormSection, ShowIf } from "@/redux/types/form";
import { maxFilesOf } from "@/redux/types/form";

/**
 * Answers keyed by question key (same rules as backend/utils/formAnswers.js, checked again there):
 *   text, long_text, email, phone, date, select → string · number → number · checkboxes → string[]
 *   consent → true · file → file ids
 */
export type Answers = Record<string, any>;
export type Language = "am" | "en";

/** Text in the chosen language, falling back to the other one. */
export const pickText = (en: string | null | undefined, am: string | null | undefined, language: Language) =>
  (language === "am" ? am?.trim() || en : en?.trim() || am) || "";

const answerValue = (answers: Answers, key: string): string | undefined => {
  const a = answers[key];
  return typeof a === "string" ? a : undefined;
};

export const conditionMet = (cond: ShowIf | undefined, answers: Answers) => !cond || cond.in.includes(answerValue(answers, cond.field) ?? "\u0000");
export const sectionVisible = (s: FormSection, answers: Answers) => conditionMet(s.show_if, answers);
export const fieldVisible = (f: FormField, answers: Answers) => conditionMet(f.show_if, answers);

/** Sections and questions shown for these answers. */
export const visibleStructure = (def: FormDefinition, answers: Answers) =>
  def.sections.filter((s) => sectionVisible(s, answers)).map((s) => ({ section: s, fields: s.fields.filter((f) => fieldVisible(f, answers)) }));

const isEmpty = (v: any) => v == null || v === false || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && v.length === 0);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** Ethiopian numbers: 09…, 07…, 011…, or +251 / 251 followed by 9 digits (the server checks exactly) */
export const normalizePhone = (v: string) => {
  const d = String(v || "").replace(/[\s\-().]/g, "");
  const m = d.match(/^(?:\+?251|0)([1-9]\d{8})$/);
  return m ? `+251${m[1]}` : null;
};

type Msg = { en: string; am: string };
const M = {
  required: { en: "This answer is required.", am: "ይህ መልስ ያስፈልጋል።" },
  consent: { en: "You must agree to continue.", am: "ለመቀጠል መስማማት አለብዎት።" },
  file: { en: "Add the file.", am: "ፋይሉን ያያይዙ።" },
  email: { en: "Enter a valid email address.", am: "ትክክለኛ ኢሜይል ያስገቡ።" },
  phone: { en: "Enter a valid phone number, e.g. 0911 223344.", am: "ትክክለኛ ስልክ ቁጥር ያስገቡ፤ ለምሳሌ 0911 223344።" },
  number: { en: "Enter a number.", am: "ቁጥር ያስገቡ።" },
  whole: { en: "Enter a whole number.", am: "ሙሉ ቁጥር ያስገቡ።" },
  tooLong: { en: "The answer is too long.", am: "መልሱ በጣም ረጅም ነው።" },
} satisfies Record<string, Msg>;

/** Problems that stop sending, keyed by question key, in the chosen language. */
export const validateAnswers = (def: FormDefinition, answers: Answers, language: Language = "en") => {
  const problems: Record<string, string> = {};
  const say = (m: Msg) => m[language];
  for (const { fields } of visibleStructure(def, answers)) {
    for (const f of fields) {
      const a = answers[f.key];
      if (isEmpty(a)) {
        if (f.required) problems[f.key] = say(f.type === "consent" ? M.consent : f.type === "file" ? M.file : M.required);
        continue;
      }
      if ((f.type === "text" || f.type === "long_text") && String(a).trim().length > (f.max_length || (f.type === "text" ? 300 : 5000))) problems[f.key] = say(M.tooLong);
      if (f.type === "email" && !EMAIL.test(String(a).trim())) problems[f.key] = say(M.email);
      if (f.type === "phone" && !normalizePhone(String(a))) problems[f.key] = say(M.phone);
      if (f.type === "consent" && a !== true) problems[f.key] = say(M.consent);
      if (f.type === "file" && Array.isArray(a) && a.length > maxFilesOf(f)) problems[f.key] = language === "am" ? `ቢበዛ ${maxFilesOf(f)} ፋይል።` : `At most ${maxFilesOf(f)} files.`;
      if (f.type === "number") {
        const n = typeof a === "number" ? a : Number(String(a).trim());
        if (!Number.isFinite(n)) problems[f.key] = say(M.number);
        else if (f.integer && !Number.isInteger(n)) problems[f.key] = say(M.whole);
        else if (f.min != null && n < f.min) problems[f.key] = language === "am" ? `ቢያንስ ${f.min} መሆን አለበት።` : `Must be at least ${f.min}.`;
        else if (f.max != null && n > f.max) problems[f.key] = language === "am" ? `ቢበዛ ${f.max} መሆን አለበት።` : `Must be at most ${f.max}.`;
      }
    }
  }
  return problems;
};

/** Only the answers of questions that are shown (hidden ones are not sent). */
export const shownAnswers = (def: FormDefinition, answers: Answers) => {
  const out: Answers = {};
  for (const { fields } of visibleStructure(def, answers)) for (const f of fields) if (answers[f.key] !== undefined) out[f.key] = answers[f.key];
  return out;
};

/** A unique key from a label: "Full name" -> "full_name" (Latin letters only). */
export const keyFromLabel = (label: string, taken: Set<string>, fallback = "question") => {
  let base = label
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  if (!/^[a-z]/.test(base)) base = `${fallback}_${base}`.replace(/_+$/, "");
  let key = base || fallback;
  for (let i = 2; taken.has(key); i++) key = `${base}_${i}`;
  return key;
};

/** All question keys in a definition. */
export const allFieldKeys = (def: FormDefinition) => new Set(def.sections.flatMap((s) => s.fields.map((f) => f.key)));
