/** The people of a form: who may work with it (services/formAccess.js). */
const { validate: isUuid } = require("uuid");
const { Form, Role, User, UserForm } = require("../../models");
const { assertFormAccess, usersSeeingAll } = require("../../services/formAccess");
const { assertCanManageUser } = require("../../services/userAccessService");

const err = (status, message) => Object.assign(new Error(message), { status });
const handleError = (res, error, fallback) => {
  if (!error.status) console.error(fallback, error);
  return res.status(error.status || 500).json({ success: false, message: error.status ? error.message : fallback });
};

const findForm = async (req) => {
  if (!isUuid(req.params.id)) throw err(400, "Invalid form id.");
  const form = await Form.findByPk(req.params.id);
  if (!form) throw err(404, "Form not found.");
  await assertFormAccess(req, form.form_id);
  return form;
};

const findUser = async (id) => {
  const user = isUuid(id || "") ? await User.findByPk(id, { attributes: ["user_id", "full_name", "email"] }) : null;
  if (!user) throw err(404, "User not found.");
  return user;
};

/** GET /api/forms/:id/people → { assigned, see_all, others } */
const getPeople = async (req, res) => {
  try {
    const form = await findForm(req);
    const [users, rows, all] = await Promise.all([
      User.findAll({
        attributes: ["user_id", "full_name", "email", "is_active"],
        include: [{ model: Role, as: "roles", attributes: ["role_id", "name"], through: { attributes: [], where: { is_active: true } } }],
        order: [["full_name", "ASC"], ["user_id", "ASC"]],
      }),
      UserForm.findAll({ where: { form_id: form.form_id }, attributes: ["user_id"], raw: true }),
      usersSeeingAll(),
    ]);
    const assigned = new Set(rows.map((r) => r.user_id));
    const people = users.map((u) => ({ user_id: u.user_id, full_name: u.full_name, email: u.email, is_active: u.is_active, roles: u.roles.map((r) => r.name) }));
    return res.status(200).json({
      success: true,
      data: {
        assigned: people.filter((p) => assigned.has(p.user_id) && !all.has(p.user_id)),
        see_all: people.filter((p) => all.has(p.user_id) && p.is_active),
        others: people.filter((p) => !assigned.has(p.user_id) && !all.has(p.user_id) && p.is_active),
      },
    });
  } catch (error) {
    return handleError(res, error, "Failed to fetch the people of this form.");
  }
};

const logged = (res, action, form, user) => {
  res.locals.audit = { action, entity_type: "forms", entity_id: form.form_id, entity_label: form.name, message: `${user.full_name} (${user.email})` };
};

/** POST /api/forms/:id/people { user_id } */
const addPerson = async (req, res) => {
  try {
    const form = await findForm(req);
    const user = await findUser(req.body.user_id);
    await assertCanManageUser(req, user.user_id);
    await UserForm.findOrCreate({ where: { user_id: user.user_id, form_id: form.form_id }, defaults: { assigned_by: req.user.user_id } });
    logged(res, "forms.person_add", form, user);
    return res.status(200).json({ success: true, message: `${user.full_name} can now work with this form.` });
  } catch (error) {
    return handleError(res, error, "Failed to add the person.");
  }
};

/** DELETE /api/forms/:id/people/:userId */
const removePerson = async (req, res) => {
  try {
    const form = await findForm(req);
    const user = await findUser(req.params.userId);
    await assertCanManageUser(req, user.user_id);
    await UserForm.destroy({ where: { user_id: user.user_id, form_id: form.form_id } });
    logged(res, "forms.person_remove", form, user);
    return res.status(200).json({ success: true, message: `${user.full_name} can no longer work with this form.` });
  } catch (error) {
    return handleError(res, error, "Failed to remove the person.");
  }
};

module.exports = { getPeople, addPerson, removePerson };
