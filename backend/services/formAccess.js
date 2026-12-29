"use strict";
/**
 * Which forms a person may work with.
 *   - The permission forms:all (central_admin) means every form, also new ones.
 *   - Everyone else has the forms assigned to them (user_forms). No row, no access.
 * The role still decides what they may do there (read, export, edit …).
 * A form that is not theirs answers "not found", as if it did not exist.
 * Read from the database on every request, so a removed form is gone at once.
 */
const { sequelize, Form, UserForm } = require("../models");
const { planAssignments } = require("../utils/formAssignments");

const httpError = (status, message) => Object.assign(new Error(message), { status });

const seesAllForms = (req) => (req.user.permissions || []).includes("forms:all");

/** The ids of the forms this request may use, or null for all. */
const allowedFormIds = async (req, transaction) => {
  if (seesAllForms(req)) return null;
  const rows = await UserForm.findAll({ where: { user_id: req.user.user_id }, attributes: ["form_id"], raw: true, transaction });
  return rows.map((r) => r.form_id);
};

const canUseForm = async (req, formId, transaction) =>
  seesAllForms(req) || (await UserForm.count({ where: { user_id: req.user.user_id, form_id: formId }, transaction })) > 0;

const assertFormAccess = async (req, formId, { message = "Form not found.", transaction } = {}) => {
  if (!(await canUseForm(req, formId, transaction))) throw httpError(404, message);
};

/** Ids of the people whose role lets them see every form. */
const usersSeeingAll = async (transaction) => {
  const [rows] = await sequelize.query(
    `SELECT DISTINCT ur.user_id FROM user_roles ur
       JOIN roles r ON r.role_id = ur.role_id AND r.is_active AND r.deleted_at IS NULL
       JOIN role_permissions rp ON rp.role_id = r.role_id AND rp.is_active
       JOIN permissions p ON p.permission_id = rp.permission_id AND p.is_active
     WHERE ur.is_active AND p.resource = 'forms' AND p.action = 'all'`,
    { transaction },
  );
  return new Set(rows.map((r) => r.user_id));
};

/** Give a person exactly these forms (within the ones the signed-in person may use). Returns the names, for the audit log. */
const setUserForms = async (req, userId, formIds, transaction) => {
  const rows = await UserForm.findAll({ where: { user_id: userId }, attributes: ["form_id"], raw: true, transaction });
  const plan = planAssignments(rows.map((r) => r.form_id), formIds, await allowedFormIds(req, transaction));
  const forms = await Form.findAll({ where: { form_id: [...plan.add, ...plan.remove, ...plan.refused] }, attributes: ["form_id", "name"], raw: true, transaction });
  const nameOf = new Map(forms.map((f) => [f.form_id, f.name]));
  if (plan.refused.length || plan.add.some((id) => !nameOf.has(id))) throw httpError(400, "One or more of the chosen forms were not found.");
  if (plan.remove.length) await UserForm.destroy({ where: { user_id: userId, form_id: plan.remove }, transaction });
  if (plan.add.length) await UserForm.bulkCreate(plan.add.map((form_id) => ({ user_id: userId, form_id, assigned_by: req.user.user_id })), { transaction });
  return { added: plan.add.map((id) => nameOf.get(id)), removed: plan.remove.map((id) => nameOf.get(id)) };
};

/** "Forms assigned: A, B. Forms removed: C." or null. */
const describeChange = ({ added, removed }) =>
  [added.length && `Forms assigned: ${added.join(", ")}.`, removed.length && `Forms removed: ${removed.join(", ")}.`].filter(Boolean).join(" ") || null;

module.exports = { seesAllForms, allowedFormIds, canUseForm, assertFormAccess, usersSeeingAll, setUserForms, describeChange };
