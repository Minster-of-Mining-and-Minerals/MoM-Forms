"use strict";
const express = require("express");
const c = require("../../controllers/submission-controllers/submissionController");
const { authorize } = require("../../middlewares/authMiddleware");

/**
 * /api/submissions (admin)
 *   GET /?form_id=…            list (search, from, to, a.<key>, sort, order, page, limit)
 *   GET /export?form_id=…      Excel file of the same list
 *   GET /files/:fileId         an applicant's document
 *   GET /:id                   one response
 */
const router = express.Router();

router.get("/", authorize("submissions", "read"), c.listSubmissions);
router.get("/export", authorize("submissions", "export"), c.exportSubmissions);
router.get("/files/:fileId", authorize("submissions", "read"), c.downloadFile);
router.get("/:id", authorize("submissions", "read"), c.getSubmission);

module.exports = router;
