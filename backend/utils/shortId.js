"use strict";
/**
 * The short ID in a form's public address: /f/<id>, e.g. /f/k7m2x.
 * Characters that look alike (0/o, 1/i/l) are left out, so it can be read aloud or typed from paper.
 */
const crypto = require("crypto");

const ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
const LENGTH = 5;

const makeShortId = () => Array.from({ length: LENGTH }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join("");

/** A short ID that `isTaken(id)` says is free. */
const freeShortId = async (isTaken, tries = 20) => {
  for (let i = 0; i < tries; i++) {
    const id = makeShortId();
    if (!(await isTaken(id))) return id;
  }
  throw new Error("Could not find a free form ID.");
};

module.exports = { ALPHABET, LENGTH, makeShortId, freeShortId };
