"use strict";
const express = require("express");
const Joi = require("joi");
const c = require("../../controllers/form-controllers/formController");
const people = require("../../controllers/form-controllers/formPeopleController");
const { authorize, checkPermission } = require("../../middlewares/authMiddleware");

/**
 * /api/forms (admin)
 *   GET    /                         forms with current + draft version summary
 *   GET    /:id                      form, version list, current and draft definitions
 *   GET    /:id/versions/:versionId  one version with its definition
 *   POST   /                         new form (empty draft v1)
 *   PUT    /:id                      name, texts, dates, countdown, days of the closed page, accepting, duplicate rule, is_active
 *   DELETE /:id                      delete a form with no responses
 *   POST   /:id/draft                start a draft from the current version
 *   PUT    /:id/draft                save the draft { definition, change_note }
 *   DELETE /:id/draft                discard the draft
 *   POST   /:id/publish              publish the draft { change_note }
 *   GET    /:id/people               who may work with the form
 *   POST   /:id/people               give it to a person { user_id }
 *   DELETE /:id/people/:userId       take it away from a person
 * Everyone but those with forms:all works only with the forms assigned to them (services/formAccess.js).
 */
const router = express.Router();

const validate = (schema) => (req, res, next) => {
  const { error, value } = schema.validate(req.body ?? {}, { stripUnknown: true, abortEarly: true });
  if (error) return res.status(400).json({ success: false, message: error.details[0].message });
  req.body = value;
  next();
};

const longText = Joi.string().trim().max(4000).allow("", null);
const formFields = {
  name: Joi.string().trim().min(3).max(200).messages({ "string.min": "Form name must be at least 3 characters." }),
  name_am: Joi.string().trim().max(300).allow("", null),
  code: Joi.string().trim().max(40).pattern(/^[A-Za-z0-9_-]+$/).allow("", null).messages({ "string.pattern.base": "Code may use letters, numbers, - and _." }),
  description: longText,
  description_am: longText,
  success_message: longText,
  success_message_am: longText,
  opens_at: Joi.date().iso().allow(null),
  closes_at: Joi.date().iso().allow(null),
  accepting: Joi.boolean(),
  show_countdown: Joi.boolean(),
  closed_page_days: Joi.number().integer().min(0).max(365).messages({ "number.base": "Enter the number of days, 0 to 365.", "number.integer": "Enter whole days.", "number.min": "Enter 0 to 365 days.", "number.max": "Enter 0 to 365 days." }),
  unique_field_key: Joi.string().pattern(/^[a-z][a-z0-9_]{0,59}$/).allow("", null),
};
const createFormSchema = Joi.object({ ...formFields, name: formFields.name.required().messages({ "any.required": "Form name is required." }) });
const updateFormSchema = Joi.object({ ...formFields, is_active: Joi.boolean() }).min(1).messages({ "object.min": "Nothing to update." });
// The definition itself is checked in detail by utils/formDefinition.js
const saveDraftSchema = Joi.object({ definition: Joi.object().required().unknown(true), change_note: Joi.string().trim().max(2000).allow("", null) });
const publishSchema = Joi.object({ change_note: Joi.string().trim().max(2000).allow("", null) });
const personSchema = Joi.object({ user_id: Joi.string().guid().required().messages({ "any.required": "Choose a person." }) });

router.get("/", authorize("forms", "read"), c.getForms);
router.get("/:id", authorize("forms", "read"), c.getFormById);
router.get("/:id/versions/:versionId", authorize("forms", "read"), c.getFormVersion);
router.post("/", authorize("forms", "create"), validate(createFormSchema), c.createForm);
router.put("/:id", authorize("forms", "update"), validate(updateFormSchema), c.updateForm);
router.delete("/:id", authorize("forms", "delete"), c.deleteForm);
router.post("/:id/draft", authorize("forms", "update"), c.createDraft);
router.put("/:id/draft", authorize("forms", "update"), validate(saveDraftSchema), c.saveDraft);
router.delete("/:id/draft", authorize("forms", "update"), c.discardDraft);
router.post("/:id/publish", authorize("forms", "publish"), validate(publishSchema), c.publishDraft);
router.get("/:id/people", authorize("forms", "read"), checkPermission("users", "read"), people.getPeople);
router.post("/:id/people", authorize("forms", "read"), checkPermission("users", "update"), validate(personSchema), people.addPerson);
router.delete("/:id/people/:userId", authorize("forms", "read"), checkPermission("users", "update"), people.removePerson);

module.exports = router;
