"use strict";
/**
 * Base data, safe to run on every start (adds only what is missing):
 *   - the one organisation row (all accounts belong to it)
 *   - user types, permissions and three roles
 *   - the first administrator, only when ADMIN_EMAIL and ADMIN_PASSWORD are set in .env
 *     (they must change the password at first sign-in)
 */
const { v4: uuidv4 } = require("uuid");
const bcrypt = require("bcrypt");
const { ROOT_SECTOR_ID } = require("../utils/sectorConstants");

const PERMISSIONS = {
  users: ["read", "create", "update", "delete", "assign_role"],
  roles: ["read", "create", "update", "delete", "assign_permission"],
  permissions: ["read", "update"],
  audit: ["read"],
  // forms:all = works with every form; without it, only with the forms assigned to the person
  forms: ["read", "create", "update", "delete", "publish", "all"],
  submissions: ["read", "export"],
};

const ROLES = [
  { name: "central_admin", description: "Administrator: manages forms, responses and accounts (all permissions)", perms: "all" },
  { name: "response_officer", description: "Reads responses and exports them to Excel", perms: ["forms:read", "submissions:read", "submissions:export"] },
  { name: "viewer", description: "Reads responses only", perms: ["forms:read", "submissions:read"] },
];

module.exports = {
  async up(queryInterface) {
    const q = queryInterface.sequelize;
    const now = new Date();
    const t = await q.transaction();
    try {
      await q.query(
        `INSERT INTO sector_nodes (sector_node_id, name, name_am, level, is_active, created_at, updated_at)
         VALUES (:id, 'Ministry of Mines', 'ማዕድን ሚኒስቴር', 0, true, now(), now()) ON CONFLICT (sector_node_id) DO NOTHING`,
        { replacements: { id: ROOT_SECTOR_ID }, transaction: t },
      );

      for (const name of ["internal", "external"]) {
        await q.query(`INSERT INTO user_types (user_type_id, name, description, created_at, updated_at) VALUES (:id, :name, :d, now(), now()) ON CONFLICT (name) DO NOTHING`, {
          replacements: { id: uuidv4(), name, d: name === "internal" ? "Ministry staff" : "Outside the ministry" },
          transaction: t,
        });
      }

      for (const [resource, actions] of Object.entries(PERMISSIONS)) {
        for (const action of actions) {
          await q.query(`INSERT INTO permissions (permission_id, resource, action, is_active, created_at, updated_at) VALUES (:id, :resource, :action, true, now(), now()) ON CONFLICT (resource, action) DO NOTHING`, {
            replacements: { id: uuidv4(), resource, action },
            transaction: t,
          });
        }
      }
      const [perms] = await q.query(`SELECT permission_id, resource || ':' || action AS code FROM permissions`, { transaction: t });

      for (const r of ROLES) {
        let [[role]] = await q.query(`SELECT role_id FROM roles WHERE name = :name AND sector_node_id IS NULL AND deleted_at IS NULL`, { replacements: { name: r.name }, transaction: t });
        if (!role) {
          role = { role_id: uuidv4() };
          await q.query(`INSERT INTO roles (role_id, name, description, is_active, created_at, updated_at) VALUES (:id, :name, :d, true, now(), now())`, {
            replacements: { id: role.role_id, name: r.name, d: r.description },
            transaction: t,
          });
          // Permissions only when the role is new: changes made later on the Roles page are kept
          const chosen = r.perms === "all" ? perms : perms.filter((p) => r.perms.includes(p.code));
          for (const p of chosen) {
            await q.query(`INSERT INTO role_permissions (role_permission_id, role_id, permission_id, is_active, created_at, updated_at) VALUES (:id, :role, :perm, true, now(), now()) ON CONFLICT DO NOTHING`, {
              replacements: { id: uuidv4(), role: role.role_id, perm: p.permission_id },
              transaction: t,
            });
          }
        }
        // The administrator always has every permission (also ones added in later versions)
        if (r.perms === "all") {
          for (const p of perms) {
            await q.query(`INSERT INTO role_permissions (role_permission_id, role_id, permission_id, is_active, created_at, updated_at) VALUES (:id, :role, :perm, true, now(), now()) ON CONFLICT DO NOTHING`, {
              replacements: { id: uuidv4(), role: role.role_id, perm: p.permission_id },
              transaction: t,
            });
          }
        }
      }

      const email = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
      const password = String(process.env.ADMIN_PASSWORD || "");
      if (email && password) {
        const [[exists]] = await q.query(`SELECT user_id FROM users WHERE lower(email) = :email`, { replacements: { email }, transaction: t });
        if (!exists) {
          if (password.length < 10) throw new Error("ADMIN_PASSWORD must be at least 10 characters.");
          const id = uuidv4();
          const [[type]] = await q.query(`SELECT user_type_id FROM user_types WHERE name = 'internal'`, { transaction: t });
          await q.query(
            `INSERT INTO users (user_id, sector_node_id, full_name, email, password, is_first_logged_in, is_active, user_type_id, created_at, updated_at)
             VALUES (:id, :sector, :name, :email, :hash, true, true, :type, now(), now())`,
            { replacements: { id, sector: ROOT_SECTOR_ID, name: process.env.ADMIN_NAME || "Administrator", email, hash: await bcrypt.hash(password, 12), type: type.user_type_id }, transaction: t },
          );
          const [[admin]] = await q.query(`SELECT role_id FROM roles WHERE name = 'central_admin' AND sector_node_id IS NULL AND deleted_at IS NULL`, { transaction: t });
          await q.query(`INSERT INTO user_roles (user_role_id, user_id, role_id, assigned_at, is_active, created_at, updated_at) VALUES (:id, :user, :role, now(), true, now(), now())`, {
            replacements: { id: uuidv4(), user: id, role: admin.role_id },
            transaction: t,
          });
          console.log(`[seed] Administrator ${email} created. Sign in and change the password.`);
        }
      } else {
        const [[{ n }]] = await q.query(`SELECT COUNT(*)::int AS n FROM users`, { transaction: t });
        if (!n) console.log("[seed] No accounts yet: set ADMIN_EMAIL and ADMIN_PASSWORD in .env, then run the seeders again.");
      }
      void now;
      await t.commit();
    } catch (e) {
      await t.rollback();
      throw e;
    }
  },

  async down() {
    // Base data is not removed (accounts and roles may be in use)
  },
};
