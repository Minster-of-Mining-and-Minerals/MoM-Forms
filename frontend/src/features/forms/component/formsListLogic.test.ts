import { describe, expect, it } from "vitest";
import { FormState } from "@/redux/types/form";
import { closedPageEnds, daysUntil, orderForms, stripText } from "./formsListLogic";

const now = new Date("2026-12-23T19:00:00Z"); // 22:00 in Ethiopia
const form = (state: FormState, closes_at: string | null = null, opens_at: string | null = null, created_at = "2026-12-20T00:00:00Z") => ({ state, closes_at, opens_at, created_at });

describe("forms list", () => {
  it("puts open forms first, closing soonest first, and closed forms last", () => {
    const never = form("open");
    const late = form("open", "2027-01-08T14:30:00Z");
    const soon = form("open", "2026-12-30T14:30:00Z");
    const coming = form("not_open_yet", null, "2027-01-04T06:00:00Z");
    const draft = form("not_published");
    const older = form("ended", "2026-12-15T14:30:00Z", null, "2026-11-01T00:00:00Z");
    const newer = form("closed");
    expect(orderForms([older, never, draft, newer, late, coming, soon])).toEqual([soon, late, never, coming, draft, newer, older]);
  });
  it("counts calendar days in Ethiopia", () => {
    expect(daysUntil("2026-12-30T14:30:00Z", now)).toBe(7);
    expect(daysUntil("2026-12-23T20:59:00Z", now)).toBe(0);
    expect(daysUntil("2026-12-23T21:00:00Z", now)).toBe(1); // midnight in Ethiopia
  });
  it("writes the strip", () => {
    expect(stripText(form("open", "2026-12-30T14:30:00Z"), now)).toEqual({ big: "7", small: "days left", number: true });
    expect(stripText(form("open", "2026-12-24T14:00:00Z"), now)).toEqual({ big: "1", small: "day left", number: true });
    expect(stripText(form("open", "2026-12-23T20:00:00Z"), now)).toEqual({ big: "Today", small: "last day" });
    expect(stripText(form("open"), now).small).toBe("no closing date");
    expect(stripText(form("ended", "2026-12-15T14:30:00Z"), now)).toEqual({ big: "Closed", small: "15 Dec" });
  });
});

describe("closedPageEnds", () => {
  it("counts whole days from the closing time", () => {
    expect(new Date(closedPageEnds("2027-01-06T14:00:00Z", 7)!).toISOString()).toBe("2027-01-13T14:00:00.000Z");
    expect(closedPageEnds("2027-01-06T14:00:00Z", 0)).toBe(Date.parse("2027-01-06T14:00:00Z"));
    expect(closedPageEnds(null, 7)).toBeNull();
  });
});
