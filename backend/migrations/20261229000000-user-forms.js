"use strict";
/**
 * user_forms: which forms a person may work with. Their role still says what they may do there.
 * People who see every form (permission forms:all, central_admin) need no rows.
 * The permission is added here and not only in the seeder, because seeders run once per database.
 * Accounts that exist now keep the forms they see now: each gets every current form.
 */
module.exports = {
  up: (queryInterface, Sequelize) =>
    queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        "user_forms",
        {
          user_form_id: { type: Sequelize.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal("gen_random_uuid()") },
          user_id: { type: Sequelize.UUID, allowNull: false, references: { model: "users", key: "user_id" }, onDelete: "CASCADE", onUpdate: "CASCADE" },
          form_id: { type: Sequelize.UUID, allowNull: false, references: { model: "forms", key: "form_id" }, onDelete: "CASCADE", onUpdate: "CASCADE" },
          assigned_by: { type: Sequelize.UUID, allowNull: true, references: { model: "users", key: "user_id" }, onDelete: "SET NULL", onUpdate: "CASCADE" },
          created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal("now()") },
          updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal("now()") },
        },
        { transaction },
      );
      await queryInterface.addConstraint("user_forms", { fields: ["user_id", "form_id"], type: "unique", name: "user_forms_user_form_key", transaction });
      await queryInterface.addIndex("user_forms", ["form_id"], { name: "user_forms_form_id", transaction });
      await queryInterface.sequelize.query(
        `INSERT INTO user_forms (user_id, form_id)
         SELECT u.user_id, f.form_id FROM users u CROSS JOIN forms f
         WHERE NOT EXISTS (
           SELECT 1 FROM user_roles ur JOIN roles r ON r.role_id = ur.role_id
           WHERE ur.user_id = u.user_id AND ur.is_active AND r.name = 'central_admin' AND r.sector_node_id IS NULL AND r.deleted_at IS NULL)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `INSERT INTO permissions (permission_id, resource, action, is_active, created_at, updated_at)
         VALUES (gen_random_uuid(), 'forms', 'all', true, now(), now()) ON CONFLICT (resource, action) DO NOTHING`,
        { transaction },
      );
      // On a new database there are no roles yet: the seeder gives it to central_admin
      await queryInterface.sequelize.query(
        `INSERT INTO role_permissions (role_permission_id, role_id, permission_id, is_active, created_at, updated_at)
         SELECT gen_random_uuid(), r.role_id, p.permission_id, true, now(), now() FROM roles r CROSS JOIN permissions p
         WHERE r.name = 'central_admin' AND r.sector_node_id IS NULL AND r.deleted_at IS NULL AND p.resource = 'forms' AND p.action = 'all'
         ON CONFLICT DO NOTHING`,
        { transaction },
      );
    }),
  down: (queryInterface) =>
    queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query(`DELETE FROM role_permissions WHERE permission_id IN (SELECT permission_id FROM permissions WHERE resource = 'forms' AND action = 'all')`, { transaction });
      await queryInterface.sequelize.query(`DELETE FROM permissions WHERE resource = 'forms' AND action = 'all'`, { transaction });
      await queryInterface.dropTable("user_forms", { transaction });
    }),
};
