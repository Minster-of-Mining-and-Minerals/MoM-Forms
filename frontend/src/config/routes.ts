// config/routes.ts
import { PermissionKey } from "@/lib/permissions";

export interface RouteConfig {
  path: string;
  permissions?: {
    anyPermissions?: PermissionKey[];
    allPermissions?: PermissionKey[];
    onlyPermissions?: PermissionKey[];
  };
}

// Most specific first: the first matching path wins
export const routePermissions: RouteConfig[] = [
  { path: "/responses", permissions: { anyPermissions: ["SUBMISSIONS:READ"] } },
  { path: "/forms", permissions: { anyPermissions: ["FORMS:READ"] } },
  { path: "/audit-log", permissions: { allPermissions: ["AUDIT:READ"] } },
  { path: "/users/list", permissions: { allPermissions: ["USERS:READ"] } },
  { path: "/users/roles", permissions: { allPermissions: ["ROLES:READ"] } },
  { path: "/users/permissions", permissions: { allPermissions: ["PERMISSIONS:READ"] } },
];

// Helper to get permissions for a path (strips locale prefix, supports nested routes)
export function getPermissionsForPath(path: string) {
  const normalized = path.replace(/^\/(en|am)(?=\/|$)/, "") || "/";
  const route = routePermissions.find(
    (r) => normalized === r.path || normalized.startsWith(`${r.path}/`),
  );
  return route?.permissions;
}
