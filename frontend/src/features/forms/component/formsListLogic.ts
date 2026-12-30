/** How the Forms page orders and describes forms (tested in formsListLogic.test.ts). */
import { FormListItem, FormState } from "@/redux/types/form";
import { formatDayMonth, localDay } from "@/utils/date";

type Dated = Pick<FormListItem, "state" | "opens_at" | "closes_at" | "created_at">;

/** Open, opening later, not published, closed */
const RANK: Record<FormState, number> = { open: 0, not_open_yet: 1, not_published: 2, closed: 3, ended: 3, inactive: 3 };

const time = (iso: string | null, missing: number) => (iso ? Date.parse(iso) : missing);

/** Open forms closing soonest first, then coming forms opening soonest first, drafts, and closed forms, newest first. */
export const orderForms = <T extends Dated>(forms: T[]): T[] =>
  [...forms].sort((a, b) => {
    const rank = RANK[a.state] - RANK[b.state];
    if (rank) return rank;
    const newest = Date.parse(b.created_at) - Date.parse(a.created_at);
    if (a.state === "open") {
      const [x, y] = [time(a.closes_at, Number.MAX_VALUE), time(b.closes_at, Number.MAX_VALUE)];
      return x === y ? newest : x - y;
    }
    if (a.state === "not_open_yet") return time(a.opens_at, 0) - time(b.opens_at, 0) || newest;
    return newest;
  });

/** Calendar days (Ethiopia time) from now to a moment: 0 = today. */
export const daysUntil = (iso: string, now = new Date()) => Math.round((Date.parse(localDay(iso)) - Date.parse(localDay(now.toISOString()))) / 86400e3);

/** When the link stops saying "This form is closed" and shows "page not found" (ms), or null without a closing time. */
export const closedPageEnds = (closesAt: string | null, days: number) => (closesAt ? Date.parse(closesAt) + days * 86400e3 : null);

/** The coloured strip at the start of a row: a big word or number and a small line. */
export function stripText(f: Dated, now = new Date()): { big: string; small: string; number?: boolean } {
  switch (f.state) {
    case "open": {
      if (!f.closes_at) return { big: "Open", small: "no closing date" };
      const n = daysUntil(f.closes_at, now);
      return n <= 0 ? { big: "Today", small: "last day" } : { big: String(n), small: n === 1 ? "day left" : "days left", number: true };
    }
    case "not_open_yet":
      return { big: formatDayMonth(f.opens_at), small: "opens" };
    case "not_published":
      return { big: "Draft", small: "not published" };
    case "ended":
      return { big: "Closed", small: formatDayMonth(f.closes_at) };
    case "closed":
      return { big: "Closed", small: "by hand" };
    case "inactive":
      return { big: "Off", small: "deactivated" };
  }
}
