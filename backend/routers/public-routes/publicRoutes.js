"use strict";
const express = require("express");
const multer = require("multer");
const crypto = require("crypto");
const path = require("path");
const c = require("../../controllers/public-controllers/publicFormController");
const { rateLimit } = require("../../middlewares/rateLimit");
const { TMP } = require("../../services/fileStorage");
const { MAX_FILE_MB } = require("../../utils/formDefinition");

/**
 * /api/public (no login)
 *   GET    /forms/:slug                    the published form (404 when closed); :slug is the short ID
 *   POST   /forms/:slug/files              upload one file (multipart: file, field_key, upload_token)
 *   DELETE /forms/:slug/files/:fileId      remove an upload before submitting (X-Upload-Token)
 *   POST   /forms/:slug/submissions        send the answers
 *
 * Many applicants share one address on mobile networks, so the limits are generous; set them in .env.
 */
const router = express.Router();
const n = (v, d) => Math.max(1, Number(v) || d);

const readLimit = rateLimit({ windowMs: 60 * 1000, max: n(process.env.RATE_LIMIT_READ_PER_MIN, 120) });
const fileLimit = rateLimit({ windowMs: 10 * 60 * 1000, max: n(process.env.RATE_LIMIT_FILES_PER_10MIN, 60) });
const submitLimit = rateLimit({ windowMs: 10 * 60 * 1000, max: n(process.env.RATE_LIMIT_SUBMIT_PER_10MIN, 20), message: "Too many forms sent from this network. Please wait a few minutes and try again." });

// Files go to a temp file first; the controller checks the real type and the question's size limit
const receive = multer({
  storage: multer.diskStorage({
    destination: TMP,
    filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}${path.extname(file.originalname || "").slice(0, 10).replace(/[^.\w]/g, "")}`),
  }),
  limits: { fileSize: MAX_FILE_MB * 1024 * 1024, files: 1, fields: 5, fieldSize: 200 },
}).single("file");
const upload = (req, res, next) =>
  receive(req, res, (err) => {
    if (!err) return next();
    if (err.code === "LIMIT_FILE_SIZE") return res.status(413).json({ success: false, message: `The file is too large. The limit is ${MAX_FILE_MB} MB.` });
    return res.status(400).json({ success: false, message: "Send one file." });
  });

router.get("/forms/:slug", readLimit, c.getPublicForm);
router.post("/forms/:slug/files", fileLimit, upload, c.uploadFile);
router.delete("/forms/:slug/files/:fileId", fileLimit, c.removeFile);
router.post("/forms/:slug/submissions", submitLimit, express.json({ limit: "200kb" }), c.submit);

module.exports = router;
