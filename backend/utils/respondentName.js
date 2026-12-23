/**
 * The name to show for a response: the answer to the form's first question when that is a short text
 * (usually "Full name"), otherwise null. Same rule as the first column of the Responses table.
 */
const { allFields } = require("./formDefinition");

const respondentName = (definition, answers) => {
  const first = allFields(definition).find((f) => f.type !== "file" && f.type !== "consent" && !f.show_if);
  if (first?.type !== "text") return null;
  return String(answers?.[first.key] ?? "").trim() || null;
};

module.exports = { respondentName };
