import { describe, expect, it } from "vitest";
import { FormState } from "@/redux/types/form";
import { canReopen, daysUntil, groupForms, statusLine, timeUsed } from "./formsListLogic";

const now = new Date("2026-12-23T19:00:00Z"); // 22:00 in Ethiopia
const form = (state: FormState, closes_at: string | null = null, opens_at: string | null = null, created_at = "2026-12-20T00:00:00Z") => ({ state, closes_at, opens_at, created_at });

describe("forms list", () => {
  it("groups by status, closing soonest first, and leaves out empty groups", () => {
    const never = form("open");
    const late = form("open", "2027-01-08T14:30:00Z");
    const soon = form("open", "2026-12-30T14:30:00Z");
    const ended = form("ended", "2026-12-15T14:30:00Z");
    expect(groupForms([never, ended, late, soon])).toEqual([
      { title: "Open", forms: [soon, late, never] },
      { title: "Closed", forms: [ended] },
    ]);
  });
  it("counts calendar days in Ethiopia", () => {
    expect(daysUntil("2026-12-30T14:30:00Z", now)).toBe(7);
    expect(daysUntil("2026-12-23T20:59:00Z", now)).toBe(0);
    expect(daysUntil("2026-12-23T21:00:00Z", now)).toBe(1); // midnight in Ethiopia
  });
  it("says how long is left", () => {
    expect(statusLine(form("open", "2026-12-23T20:00:00Z"), now)).toBe("Closes today");
    expect(statusLine(form("open", "2026-12-24T14:00:00Z"), now)).toBe("1 day left");
    expect(statusLine(form("open"), now)).toBe("No closing date");
    expect(statusLine(form("ended", "2026-12-15T14:30:00Z"), now)).toBe("Closed 15 Dec");
  });
  it("works out the time used", () => {
    expect(timeUsed(form("open", "2026-12-27T00:00:00Z", "2026-12-19T00:00:00Z"), new Date("2026-12-23T00:00:00Z"))).toBe(0.5);
    expect(timeUsed(form("open"), now)).toBeNull();
  });
  it("offers reopening only when it would open the form", () => {
    expect(canReopen(form("closed", "2026-12-30T14:30:00Z"), now)).toBe(true);
    expect(canReopen(form("closed", "2026-12-15T14:30:00Z"), now)).toBe(false);
    expect(canReopen(form("inactive"), now)).toBe(false);
  });
});
