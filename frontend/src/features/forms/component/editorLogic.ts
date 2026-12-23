import type { ChoiceOption, FieldType, FormDefinition, FormField, ShowIf } from "@/redux/types/form";
import { keyFromLabel } from "./formLogic";

/** Rules of the form builder (the server checks the same again: backend/utils/formDefinition.js). */

/** What is selected in the builder: its settings show on the right. */
export type Selection = { kind: "field" | "section"; key: string } | null;

export interface DefinitionProblem {
  kind: "field" | "section";
  key: string;
  text: string;
}

/** A new, empty choice. Its value never changes and is never reused, so old answers can't get a new meaning. */
export const newChoice = (): ChoiceOption => ({ value: `c_${Math.random().toString(36).slice(2, 10).padEnd(8, "0")}`, label: "", label_am: "" });

/** Sensible starting options for each type. */
export const defaultsFor = (type: FieldType): Partial<FormField> => {
  if (type === "select") return { options: [newChoice(), newChoice()], display: "buttons" };
  if (type === "checkboxes") return { options: [newChoice(), newChoice()] };
  if (type === "file") return { accept: ["document", "image"], max_files: 1, max_size_mb: 5 };
  if (type === "consent") return { text: "", text_am: "" };
  return {};
};

const blank = (v?: string | null) => !v?.trim();

/** Things that stop the draft from being saved, in form order. */
export const definitionProblems = (def: FormDefinition): DefinitionProblem[] => {
  const out: DefinitionProblem[] = [];
  const earlier = new Map<string, FormField>();
  const conditionProblem = (c?: ShowIf) => {
    if (!c) return null;
    const source = earlier.get(c.field);
    if (!source || source.type !== "select") return "“Show only when” uses a question that is not above it any more";
    if (!c.in.length) return "Tick an answer under “Show only when”";
    if (c.in.some((v) => !source.options?.some((o) => o.value === v))) return "“Show only when” uses a choice that was removed; tick the answers again";
    return null;
  };
  for (const s of def.sections) {
    const add = (text: string | null) => text && out.push({ kind: "section", key: s.key, text });
    if (blank(s.title)) add("Write the section title (English)");
    add(conditionProblem(s.show_if));
    for (const f of s.fields) {
      const addF = (text: string | null) => text && out.push({ kind: "field", key: f.key, text });
      if (blank(f.label) && blank(f.label_am)) addF("Write the question");
      if (f.type === "select" || f.type === "checkboxes") {
        if (!f.options?.length) addF("Add at least one choice");
        else if (f.options.some((o) => blank(o.label) && blank(o.label_am))) addF("Fill in or remove the empty choices");
      }
      if (f.type === "consent" && blank(f.text) && blank(f.text_am)) addF("Write the statement people agree to");
      if (f.type === "number" && f.min != null && f.max != null && f.min > f.max) addF("The minimum is above the maximum");
      addF(conditionProblem(f.show_if));
      earlier.set(f.key, f);
    }
  }
  return out;
};

/** The definition as it is sent: a choice written only in Amharic also gets that text as its main label. */
export const toSave = (def: FormDefinition): FormDefinition => ({
  sections: def.sections.map((s) => ({
    ...s,
    fields: s.fields.map((f) => (f.options ? { ...f, options: f.options.map((o) => ({ ...o, label: o.label?.trim() || o.label_am?.trim() || "" })) } : f)),
  })),
});

/** "Education level is Other / Diploma" */
export const conditionText = (def: FormDefinition, c: ShowIf) => {
  const source = def.sections.flatMap((s) => s.fields).find((f) => f.key === c.field);
  const answers = c.in.map((v) => {
    const o = source?.options?.find((x) => x.value === v);
    return o?.label || o?.label_am || v;
  });
  return `${source?.label || source?.label_am || c.field} is ${answers.join(" / ") || "…"}`;
};

/** Every question and section that is shown because of this question. */
export const dependentsOf = (def: FormDefinition, key: string) => def.sections.reduce((n, s) => n + (s.show_if?.field === key ? 1 : 0) + s.fields.filter((f) => f.show_if?.field === key).length, 0);

/** Remove conditions that depend on these questions (they are being deleted). Changes `def`. */
export const clearConditionsOn = (def: FormDefinition, keys: Set<string>) => {
  for (const s of def.sections) {
    if (s.show_if && keys.has(s.show_if.field)) delete s.show_if;
    for (const f of s.fields) if (f.show_if && keys.has(f.show_if.field)) delete f.show_if;
  }
};

/**
 * Questions added in this sitting get their key from their English text ("new_text" → "full_name").
 * Older questions keep theirs: responses are stored under it. Returns the same object when nothing changes.
 */
export const nameNewQuestions = (def: FormDefinition, fresh: Set<string>, reserved: Set<string>, skip: (string | null | undefined)[] = []): FormDefinition => {
  const renamed = new Map<string, string>();
  const taken = new Set([...reserved, ...def.sections.flatMap((s) => s.fields.map((f) => f.key))]);
  for (const f of def.sections.flatMap((s) => s.fields)) {
    if (!fresh.has(f.key) || blank(f.label) || skip.includes(f.key)) continue;
    taken.delete(f.key);
    const key = keyFromLabel(f.label!, taken);
    taken.add(key);
    if (key !== f.key) renamed.set(f.key, key);
  }
  if (!renamed.size) return def;
  renamed.forEach((key) => fresh.add(key));
  const cond = <T extends { show_if?: ShowIf }>(x: T): T => (x.show_if && renamed.has(x.show_if.field) ? { ...x, show_if: { ...x.show_if, field: renamed.get(x.show_if.field)! } } : x);
  return { sections: def.sections.map((s) => ({ ...cond(s), fields: s.fields.map((f) => ({ ...cond(f), key: renamed.get(f.key) ?? f.key })) })) };
};
