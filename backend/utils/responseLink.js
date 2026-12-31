/**
 * The "Response details" cell of the Excel file: the words "Open response", linked to the response's page.
 * It is a HYPERLINK formula, not a cell link: the address then stays with its row when the sheet is sorted.
 */
const LABEL = "Open response";
const siteUrl = () => (String(process.env.FRONTEND_URL || "").split(",")[0].trim() || "http://localhost:3000").replace(/\/+$/, "");
const responseLink = (submissionId) => ({ formula: `HYPERLINK("${siteUrl()}/en/responses/${submissionId}","${LABEL}")`, result: LABEL });

module.exports = { responseLink };
