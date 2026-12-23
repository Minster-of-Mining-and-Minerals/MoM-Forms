"use strict";

/**
 * The one organisation row every account belongs to (created by the first migration).
 * The account code is shared with the inspection system, which has several sectors; here there is
 * only this one, it is never shown, and every account sees everything its permissions allow.
 */
const ROOT_SECTOR_ID = "c991de46-1e0c-4027-8152-deadc08abd2d";

module.exports = { ROOT_SECTOR_ID };
