"use strict";
/**
 * The permission roles:assign_permission, needed to create a role with permissions or to change a role's
 * permissions. The routes asked for it but no database had it, so even central_admin was refused.
 * Added here for existing databases (seeders run once per database); new ones also get it from the seeder.
 */
module.exports = {
  up: (queryInterface) =>
    queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query(
        `INSERT INTO permissions (permission_id, resource, action, is_active, created_at, updated_at)
         VALUES (gen_random_uuid(), 'roles', 'assign_permission', true, now(), now()) ON CONFLICT (resource, action) DO NOTHING`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `INSERT INTO role_permissions (role_permission_id, role_id, permission_id, is_active, created_at, updated_at)
         SELECT gen_random_uuid(), r.role_id, p.permission_id, true, now(), now() FROM roles r CROSS JOIN permissions p
         WHERE r.name = 'central_admin' AND r.sector_node_id IS NULL AND r.deleted_at IS NULL AND p.resource = 'roles' AND p.action = 'assign_permission'
         ON CONFLICT DO NOTHING`,
        { transaction },
      );
    }),
  down: (queryInterface) =>
    queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query(`DELETE FROM role_permissions WHERE permission_id IN (SELECT permission_id FROM permissions WHERE resource = 'roles' AND action = 'assign_permission')`, { transaction });
      await queryInterface.sequelize.query(`DELETE FROM permissions WHERE resource = 'roles' AND action = 'assign_permission'`, { transaction });
    }),
};
