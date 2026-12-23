"use client";

import { useEffect } from "react";
import { useRouter } from "@/i18n/navigation";
import { NAVIGATION } from "@/navigation.config";
import { canAccessItem } from "@/lib/can-access";
import { usePermissions } from "@/hooks/usePermissions";

/** After sign-in: go to the first page of the menu this account may open. */
export default function StartPage() {
  const router = useRouter();
  const { permissions, isLoading } = usePermissions();

  useEffect(() => {
    if (isLoading) return;
    const first = NAVIGATION.flatMap((n) => (n.children?.length ? n.children : [n])).find((n) => canAccessItem(n, permissions));
    router.replace(first?.url || "/profile");
  }, [isLoading, permissions, router]);

  return <div className="p-8 text-sm text-muted-foreground">Loading…</div>;
}
