import { KeyRound, Shield } from "lucide-react";
import type { ElementType } from "react";
import type { Notification } from "@/redux/types/notification";

/**
 * Notification types sent by the backend, grouped for the bell dropdown and
 * the notifications page. Unknown types fall into SYSTEM.
 */
export const NOTIFICATION_CATEGORY_MAP = {
  ACCOUNT: ["ACCOUNT_NEW_SIGNIN", "ACCOUNT_PASSWORD_CHANGED"],
  SYSTEM: ["SYSTEM_ALERT", "BROADCAST_MESSAGE"],
} as const;

export type NotificationCategory = keyof typeof NOTIFICATION_CATEGORY_MAP;

export const NOTIFICATION_CATEGORIES: { key: NotificationCategory; label: string; icon: ElementType }[] = [
  { key: "ACCOUNT", label: "My account", icon: KeyRound },
  { key: "SYSTEM", label: "System", icon: Shield },
];

export const matchesNotificationCategory = (category: NotificationCategory, type: string): boolean =>
  (NOTIFICATION_CATEGORY_MAP[category] as readonly string[]).includes(type);

export const getNotificationCategory = (type: string): NotificationCategory =>
  NOTIFICATION_CATEGORIES.find((c) => matchesNotificationCategory(c.key, type))?.key ?? "SYSTEM";

/** Page a notification should open, or null when it has nothing to link to. */
export const getNotificationLink = (n: Notification): string | null => {
  // About the person's own account (new sign-in, password changed): their profile
  if (n.related_entity_type === "account") return "/profile";
  return null;
};
