"use strict";
/**
 * Whether a form takes responses now.
 *   not_published  no published version yet
 *   inactive       the form is switched off
 *   closed         closed by hand
 *   not_open_yet   before opens_at
 *   ended          after closes_at
 *   open           people can submit
 */
const windowState = (form, hasPublished, now = new Date()) => {
  if (!hasPublished) return "not_published";
  if (!form.is_active) return "inactive";
  if (!form.accepting) return "closed";
  if (form.opens_at && now < new Date(form.opens_at)) return "not_open_yet";
  if (form.closes_at && now >= new Date(form.closes_at)) return "ended";
  return "open";
};

/**
 * Whether the form's link shows a page. After closes_at it says "This form is closed" for
 * closed_page_days days. In every other state it answers "not found".
 */
const hasPublicPage = (form, state, now = new Date()) => {
  if (state === "open" || state === "not_open_yet") return true;
  return state === "ended" && now.getTime() < new Date(form.closes_at).getTime() + (form.closed_page_days || 0) * 86400e3;
};

module.exports = { windowState, hasPublicPage };
