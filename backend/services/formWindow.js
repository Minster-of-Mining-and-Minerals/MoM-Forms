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

/** Forms in any other state have no public page: it answers "not found". */
const isPublicState = (state) => state === "open" || state === "not_open_yet";

module.exports = { windowState, isPublicState };
