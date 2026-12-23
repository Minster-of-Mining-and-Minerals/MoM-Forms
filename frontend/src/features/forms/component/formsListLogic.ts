/** How the Forms page groups, orders and describes forms (tested in formsListLogic.test.ts). */
import { FormListItem, FormState } from "@/redux/types/form";
import { formatDayMonth, localDay } from "@/utils/date";

type Dated = Pick<FormListItem, "state" | "opens_at" | "closes_at" | "created_at">;

const GROUPS: { title: string; states: FormState[] }[] = [
  { title: "Open", states: ["open"] },
  { title: "Opening later", states: ["not_open_yet"] },
  { title: "Not published", states: ["not_published"] },
  { title: "Closed", states: ["closed", "ended", "inactive"] },
];

const time = (iso: string | null, missing: number) => (iso ? Date.parse(iso) : missing);

/** Open forms closing soonest first, coming forms opening soonest first, the others newest first. Empty groups are left out. */
export function groupForms<T extends Dated>(forms: T[]): { title: string; forms: T[] }[] {
  const order = (a: T, b: T) => {
    const newest = Date.parse(b.created_at) - Date.parse(a.created_at);
    if (a.state === "open" && b.state === "open") {
      const [x, y] = [time(a.closes_at, Number.MAX_VALUE), time(b.closes_at, Number.MAX_VALUE)];
      return x === y ? newest : x - y;
    }
    if (a.state === "not_open_yet" && b.state === "not_open_yet") return time(a.opens_at, 0) - time(b.opens_at, 0) || newest;
    return newest;
  };
  return GROUPS.map((g) => ({ title: g.title, forms: forms.filter((f) => g.states.includes(f.state)).sort(order) })).filter((g) => g.forms.length);
}

/** Calendar days (Ethiopia time) from now to a moment: 0 = today. */
export const daysUntil = (iso: string, now = new Date()) => Math.round((Date.parse(localDay(iso)) - Date.parse(localDay(now.toISOString()))) / 86400e3);

/** The short line under a form's name. */
export function statusLine(f: Dated, now = new Date()): string {
  switch (f.state) {
    case "open": {
      if (!f.closes_at) return "No closing date";
      const n = daysUntil(f.closes_at, now);
      return n <= 0 ? "Closes today" : n === 1 ? "1 day left" : `${n} days left`;
    }
    case "not_open_yet":
      return `Opens ${formatDayMonth(f.opens_at)}`;
    case "not_published":
      return "Draft";
    case "ended":
      return `Closed ${formatDayMonth(f.closes_at)}`;
    case "closed":
      return "Closed by hand";
    case "inactive":
      return "Switched off";
  }
}

/** How much of an open form's time has passed (0 to 1), or null without a closing date. */
export function timeUsed(f: Dated, now = new Date()): number | null {
  if (!f.closes_at) return null;
  const start = Date.parse(f.opens_at ?? f.created_at);
  const end = Date.parse(f.closes_at);
  return end <= start ? 1 : Math.min(1, Math.max(0, (now.getTime() - start) / (end - start)));
}

/** Closed by hand, and its closing date has not passed: reopening it would work. */
export const canReopen = (f: Dated, now = new Date()) => f.state === "closed" && (!f.closes_at || Date.parse(f.closes_at) > now.getTime());
