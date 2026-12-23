import { describe, expect, it } from "vitest";
import type { FormDefinition } from "@/redux/types/form";
import { clearConditionsOn, conditionText, defaultsFor, definitionProblems, nameNewQuestions, toSave } from "./editorLogic";

const form = (): FormDefinition => ({
  sections: [
    {
      key: "a",
      title: "About you",
      fields: [
        { key: "level", type: "select", label: "Level", options: [{ value: "ba", label: "BA" }, { value: "other", label: "Other", label_am: "ሌላ" }] },
        { key: "new_text", type: "text", label: "Which one?", show_if: { field: "level", in: ["other"] } },
      ],
    },
  ],
});

describe("form builder rules", () => {
  it("accepts a complete form", () => expect(definitionProblems(form())).toEqual([]));

  it("reports what stops saving", () => {
    const d = form();
    d.sections[0].fields.push({ key: "x", type: "checkboxes", label: "", ...defaultsFor("checkboxes") });
    expect(definitionProblems(d).map((p) => p.key)).toEqual(["x", "x"]);
    const moved = form();
    moved.sections[0].fields.reverse();
    expect(definitionProblems(moved)).toHaveLength(1);
    const removed = form();
    removed.sections[0].fields[0].options!.pop();
    expect(definitionProblems(removed)).toHaveLength(1);
  });

  it("names new questions from their text and keeps conditions pointing to them", () => {
    const d = form();
    const fresh = new Set(["level", "new_text"]);
    d.sections[0].fields[0].label = "Education level";
    const out = nameNewQuestions(d, fresh, new Set(["which_one"]));
    expect(out.sections[0].fields.map((f) => f.key)).toEqual(["education_level", "which_one_2"]);
    expect(out.sections[0].fields[1].show_if?.field).toBe("education_level");
    expect(nameNewQuestions(out, fresh, new Set(["which_one"]))).toBe(out);
  });

  it("never renames questions that were there before, or skipped ones", () => {
    const d = form();
    expect(nameNewQuestions(d, new Set(), new Set())).toBe(d);
    expect(nameNewQuestions(d, new Set(["new_text"]), new Set(), ["new_text"])).toBe(d);
  });

  it("clears conditions of deleted questions", () => {
    const d = form();
    clearConditionsOn(d, new Set(["level"]));
    expect(d.sections[0].fields[1].show_if).toBeUndefined();
  });

  it("shows conditions in words and fills a missing English choice", () => {
    expect(conditionText(form(), { field: "level", in: ["other"] })).toBe("Level is Other");
    const d = form();
    d.sections[0].fields[0].options![1].label = "";
    expect(toSave(d).sections[0].fields[0].options![1].label).toBe("ሌላ");
  });
});
