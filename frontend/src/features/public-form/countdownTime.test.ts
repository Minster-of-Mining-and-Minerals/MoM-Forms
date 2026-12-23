import { describe, expect, it } from "vitest";
import { clockOffset, secondsLeft, split, two } from "./countdownTime";

const at = (iso: string) => Date.parse(iso);

describe("countdown", () => {
  it("counts whole seconds and stops at 0", () => {
    expect(secondsLeft("2026-12-30T14:30:00Z", at("2026-12-30T14:29:58.500Z"))).toBe(2);
    expect(secondsLeft("2026-12-30T14:30:00Z", at("2026-12-30T14:30:00Z"))).toBe(0);
    expect(secondsLeft("2026-12-30T14:30:00Z", at("2026-12-31T00:00:00Z"))).toBe(0);
  });
  it("splits into days, hours, minutes and seconds", () => {
    expect(split(6 * 86400 + 21 * 3600 + 4 * 60 + 15)).toEqual({ days: 6, hours: 21, minutes: 4, seconds: 15 });
    expect(split(86400)).toEqual({ days: 1, hours: 0, minutes: 0, seconds: 0 });
    expect(two(4)).toBe("04");
  });
  it("corrects a wrong clock on the device", () => {
    // The phone is 2 hours behind; the answer took 400 ms
    const sent = at("2026-12-23T10:00:00Z");
    const offset = clockOffset("2026-12-23T12:00:00.200Z", sent, sent + 400);
    expect(offset).toBe(2 * 3600e3);
    expect(secondsLeft("2026-12-23T12:01:00Z", sent + offset)).toBe(60);
  });
});
