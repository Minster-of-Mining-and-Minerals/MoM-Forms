import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import type { PublicForm } from "@/redux/types/form";

const API = process.env.BACKEND_INTERNAL_URL || "http://localhost:4000";

/**
 * A form for its public page, read on the server so that a closed or unknown form is a real 404.
 * "not_found": closed (and the days of the closed page are over), switched off, not published or no such form. null: the API did not answer.
 */
export const getPublicForm = cache(async (id: string): Promise<PublicForm | "not_found" | null> => {
  try {
    // The visitor's address, so the API's rate limit counts each visitor and not this server
    const forwarded = (await headers()).get("x-forwarded-for");
    const r = await fetch(`${API}/api/public/forms/${encodeURIComponent(id)}`, {
      cache: "no-store",
      headers: forwarded ? { "x-forwarded-for": forwarded } : {},
      signal: AbortSignal.timeout(10_000),
    });
    if (r.status === 404) return "not_found";
    return r.ok ? (await r.json()).data : null;
  } catch {
    return null;
  }
});
