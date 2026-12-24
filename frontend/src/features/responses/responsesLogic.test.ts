import { describe, expect, it } from "vitest";
import type { SubmissionQuestion } from "@/redux/api/submissionApi";
import { followUp, lastResponse, shortTime, sizeText, statusSentence, tableColumns } from "./responsesLogic";

const q = (key: string, type: SubmissionQuestion["type"], show_if?: SubmissionQuestion["show_if"]): SubmissionQuestion => ({ key, type, label: key, show_if });
const keys = (qs: SubmissionQuestion[]) => qs.map((x) => x.key);
const now = new Date("2026-12-23T20:00:00Z"); // 23:00 in Ethiopia

describe("responses page", () => {
  const volunteer = [q("full_name", "text"), q("phone", "phone"), q("field", "select"), q("field_other", "text", { field: "field", in: ["other"] }), q("gpa", "number"), q("cv", "file")];

  it("takes the columns from the form's questions", () => {
    const { name, columns } = tableColumns(volunteer);
    expect(name?.key).toBe("full_name");
    expect(keys(columns)).toEqual(["phone", "field", "gpa"]);
  });
  it("has no name column when the form does not start with a short text", () => {
    const { name, columns } = tableColumns([q("well", "long_text"), q("improve", "long_text")]);
    expect(name).toBeNull();
    expect(keys(columns)).toEqual(["well", "improve"]);
  });
  it("shows at most six answers beside the name, five when there are files", () => {
    const many = [q("n", "text"), ...Array.from({ length: 9 }, (_, i) => q(`q${i}`, "number"))];
    expect(tableColumns(many).columns).toHaveLength(6);
    expect(tableColumns([...many, q("cv", "file")]).columns).toHaveLength(5);
  });
  it("finds what was typed after Other", () => {
    expect(followUp(volunteer[2], volunteer, { field: "other", field_other: "Metallurgy" })).toBe("Metallurgy");
    expect(followUp(volunteer[2], volunteer, { field: "geology", field_other: "left over" })).toBe("");
  });
  it("writes file sizes", () => {
    expect([200, 640 * 1024, 8.4 * 1024 ** 2, 1.25 * 1024 ** 3].map(sizeText)).toEqual(["1 KB", "640 KB", "8.4 MB", "1.3 GB"]);
  });
  it("describes the form and the times", () => {
    const form = { opens_at: null, closes_at: "2026-12-30T14:30:00Z", created_at: "2026-12-20T00:00:00Z" };
    expect(statusSentence({ ...form, state: "open" }, now)).toBe("Open, 7 days left.");
    expect(statusSentence({ ...form, state: "open", closes_at: null }, now)).toBe("Open, no closing date.");
    expect(statusSentence({ ...form, state: "closed" }, now)).toBe("Closed by hand.");
    expect(lastResponse("2026-12-23T19:44:00Z", now)).toBe("today at 10:44 PM");
    expect(lastResponse("2026-12-22T19:44:00Z", now)).toBe("22 Dec 2026, 10:44 PM");
    expect(shortTime("2026-12-22T19:44:00Z", now)).toBe("22 Dec, 10:44 PM");
  });
});
