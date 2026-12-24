/** What the Responses page shows for a form, worked out from the form's own questions (tested in responsesLogic.test.ts). */
import type { SubmissionQuestion } from "@/redux/api/submissionApi";
import type { FormListItem } from "@/redux/types/form";
import { stripText } from "@/features/forms/component/formsListLogic";
import { formatDateTime, formatDayMonth, formatTime, localDay } from "@/utils/date";

const TABLE_TYPES = new Set(["text", "long_text", "phone", "email", "select", "checkboxes", "number", "date"]);
/** Answers next to the name; the rest are in the response's own page and the Excel file */
const MAX_COLUMNS = 6;

/**
 * The columns of the table: a short first text question (usually the name) shares its column with the
 * reference number, then the next questions. Questions that only appear after another answer
 * ("Please specify") get no column: see followUp.
 */
export function tableColumns(questions: SubmissionQuestion[]) {
  const usable = questions.filter((q) => TABLE_TYPES.has(q.type) && !q.show_if);
  const name = usable[0]?.type === "text" ? usable[0] : null;
  // The Files column needs the room of one answer
  const max = questions.some((q) => q.type === "file") ? MAX_COLUMNS - 1 : MAX_COLUMNS;
  const start = name ? 1 : 0;
  return { name, columns: usable.slice(start, start + max) };
}

/** What the person typed after choosing "Other" (or another answer that opens a text question). */
export function followUp(q: SubmissionQuestion, questions: SubmissionQuestion[], answers: Record<string, any>): string {
  if (q.type !== "select") return "";
  const next = questions.find((x) => x.type === "text" && x.show_if?.field === q.key && x.show_if.in.includes(answers[q.key]) && answers[x.key]);
  return next ? String(answers[next.key]) : "";
}

/** "Open, 7 days left." */
export function statusSentence(form: Pick<FormListItem, "state" | "opens_at" | "closes_at" | "created_at">, now = new Date()): string {
  const { big, small, number } = stripText(form, now);
  switch (form.state) {
    case "open":
      return number ? `Open, ${big} ${small}.` : form.closes_at ? "Open, closes today." : "Open, no closing date.";
    case "not_open_yet":
      return `Opens ${big}.`;
    case "not_published":
      return "Not published yet.";
    case "inactive":
      return "Deactivated.";
    default:
      return `Closed ${small}.`;
  }
}

/** "640 KB", "8.4 MB", "1.2 GB" */
export const sizeText = (bytes: number) => {
  const [size, unit] = bytes >= 1024 ** 3 ? [bytes / 1024 ** 3, "GB"] : bytes >= 1024 ** 2 ? [bytes / 1024 ** 2, "MB"] : [0, "KB"];
  return unit === "KB" ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${size.toFixed(1)} ${unit}`;
};

/** "today at 10:44 PM", or the date and time */
export const lastResponse = (iso: string, now = new Date()) => (localDay(iso) === localDay(now.toISOString()) ? `today at ${formatTime(iso)}` : formatDateTime(iso));

/** "23 Dec, 10:44 PM"; with the year when it is not this year */
export const shortTime = (iso: string, now = new Date()) =>
  localDay(iso).slice(0, 4) === localDay(now.toISOString()).slice(0, 4) ? `${formatDayMonth(iso)}, ${formatTime(iso)}` : formatDateTime(iso);
