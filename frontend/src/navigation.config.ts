import { PermissionKey } from "@/lib/permissions";
import { User2, Shield, Key, ClipboardList, Inbox, ScrollText } from "lucide-react";

export type NavItem = {
  title: string;
  url: string;
  icon: any;
  /** Sidebar group heading for top-level items (consecutive items with the same section share one heading) */
  section?: string;
  anyPermissions?: PermissionKey[];
  /** Hidden for users with any of these */
  hideIfAnyPermissions?: PermissionKey[];
  allPermissions?: PermissionKey[];
  onlyPermissions?: PermissionKey[];
  children?: NavItem[];
};

export const NAVIGATION: NavItem[] = [
  {
    title: "Responses",
    url: "/responses",
    icon: Inbox,
    section: "Forms",
    anyPermissions: ["SUBMISSIONS:READ"],
  },
  {
    title: "Forms",
    url: "/forms",
    icon: ClipboardList,
    section: "Forms",
    anyPermissions: ["FORMS:READ"],
  },
  {
    title: "Users",
    url: "/users",
    icon: User2,
    section: "Administration",
    anyPermissions: ["USERS:READ", "ROLES:READ", "PERMISSIONS:READ"],
    children: [
      { title: "Users List", url: "/users/list", icon: User2, allPermissions: ["USERS:READ"] },
      { title: "Role Management", url: "/users/roles", icon: Shield, allPermissions: ["ROLES:READ"] },
      { title: "Permission Management", url: "/users/permissions", icon: Key, allPermissions: ["PERMISSIONS:READ"] },
    ],
  },
  {
    title: "Audit Log",
    url: "/audit-log",
    icon: ScrollText,
    section: "Administration",
    allPermissions: ["AUDIT:READ"],
  },
];
