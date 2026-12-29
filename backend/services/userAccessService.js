"use strict";
/**
 * Who may manage which users and hand out which roles (no privilege escalation).
 *
 *   - Sector users manage users of their own sector only (see services/sectorScope.js).
 *   - A role can be given to a user only if it is global or belongs to the user's sector.
 *   - Anyone can only give roles whose permissions they hold themselves, so only an administrator
 *     can hand out the central_admin role.
 *   - Nobody can manage a user who holds permissions they don't have.
 * These two apply to everyone: every account of this system is in the root sector, so "central"
 * says nothing about what a person may do. central_admin holds every permission and passes them.
 */
const { Role, RolePermission, Permission } = require("../models");
const { loadUserAuthContext } = require("./permissionService");
const { httpError } = require("./sectorScope");
const { ROOT_SECTOR_ID } = require("../utils/sectorConstants");

/** Active permission keys ("resource:action") of the given roles, keyed by role id. */
const permissionsOfRoles = async (roleIds, transaction) => {
  const links = await RolePermission.findAll({
    where: { role_id: roleIds, is_active: true },
    include: [{ model: Permission, as: "permission", where: { is_active: true }, attributes: ["resource", "action"] }],
    attributes: ["role_id"],
    transaction,
  });
  const byRole = new Map(roleIds.map((id) => [id, new Set()]));
  for (const l of links) byRole.get(l.role_id)?.add(`${l.permission.resource}:${l.permission.action}`);
  return byRole;
};

/** Permissions in `wanted` that the signed-in user does not hold. */
const missingPermissions = (req, wanted) => {
  const mine = new Set(req.user.permissions || []);
  return [...wanted].filter((p) => !mine.has(p)).sort();
};

/**
 * Check that the roles may be given to a user of `targetSectorId` by this request.
 * @returns {Promise<Role[]>}
 * @throws {status, message}
 */
const assertAssignableRoles = async (req, roleIds, targetSectorId, transaction) => {
  const ids = [...new Set(roleIds || [])];
  if (!ids.length) return [];
  const roles = await Role.findAll({ where: { role_id: ids }, transaction });
  if (roles.length !== ids.length) throw httpError(400, "One or more provided role IDs are invalid.");

  const foreign = roles.find((r) => r.sector_node_id && r.sector_node_id !== targetSectorId);
  if (foreign) throw httpError(400, `The role "${foreign.name}" belongs to another sector.`);

  const byRole = await permissionsOfRoles(ids, transaction);
  const missing = missingPermissions(req, new Set([...byRole.values()].flatMap((s) => [...s])));
  if (missing.length) throw httpError(403, `You can only give roles with permissions you have yourself. Missing: ${missing.join(", ")}.`);
  return roles;
};

/** Throw 403 if someone tries to manage a person with more permissions than they have. */
const assertCanManageUser = async (req, targetUserId) => {
  if (targetUserId === req.user.user_id) return;
  const { permissions } = await loadUserAuthContext(targetUserId);
  if (missingPermissions(req, permissions).length) {
    throw httpError(403, "This user has permissions you don't have. Ask the central administrator to change this account.");
  }
};

/**
 * The sector a new (or moved) user goes into.
 * Sector users: their own sector. Central users: the sector they choose, which may be the
 * root sector itself (another central user).
 */
// This system has one organization (the Ministry): every account belongs to the root sector.
// eslint-disable-next-line no-unused-vars
const userSectorFor = async (req, requested, transaction) => ROOT_SECTOR_ID;

module.exports = { assertAssignableRoles, assertCanManageUser, userSectorFor, permissionsOfRoles, missingPermissions };
