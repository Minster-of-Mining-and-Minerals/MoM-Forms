"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { useGetFormsQuery } from "@/redux/api/formApi";

type RoleWithPermissions = { role_id: string; rolePermissions?: { is_active?: boolean; permission?: { resource?: string; action?: string } }[] };

/** Whether one of these roles sees every form (permission forms:all), so choosing forms is not needed. */
export const rolesSeeAllForms = (roles: { role_id: string }[], roleIds: string[]) =>
  (roles as RoleWithPermissions[]).some(
    (r) => roleIds.includes(r.role_id) && (r.rolePermissions ?? []).some((rp) => rp.is_active !== false && rp.permission?.resource === "forms" && rp.permission?.action === "all"),
  );

/** Tick the forms a user may work with (create and edit user windows). */
export function FormsPicker({ value, onChange, seesAll, labelClass }: { value: string[]; onChange: (ids: string[]) => void; seesAll: boolean; labelClass?: string }) {
  const { data: forms = [], isLoading, isError } = useGetFormsQuery(undefined, { refetchOnMountOrArgChange: true });
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const shown = term ? forms.filter((f) => `${f.name} ${f.name_am ?? ""} ${f.slug}`.toLowerCase().includes(term)) : forms;
  // Only forms in this list are counted: the user may have others this person can't see
  const chosen = forms.filter((f) => value.includes(f.form_id)).length;

  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className={`mb-2 ${labelClass ?? "text-sm font-semibold text-slate-700"}`}>Forms</legend>
      {seesAll ? (
        <p className="rounded-md bg-slate-100 px-3 py-2.5 text-sm text-slate-700">This role sees every form, so there is nothing to choose.</p>
      ) : isError ? (
        <p className="text-sm text-red-600">Could not load the forms.</p>
      ) : (
        <>
          {forms.length > 8 && <Input value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search forms" placeholder="Search forms" className="h-10 border-slate-300 bg-white" />}
          <div className="max-h-48 divide-y divide-slate-100 overflow-y-auto rounded-md border border-slate-300 bg-white">
            {shown.map((f) => (
              <label key={f.form_id} className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 text-sm text-slate-800 hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={value.includes(f.form_id)}
                  onChange={(e) => onChange(e.target.checked ? [...value, f.form_id] : value.filter((id) => id !== f.form_id))}
                  className="h-4 w-4 shrink-0 accent-primary"
                />
                <span className="min-w-0 break-words">{f.name}</span>
              </label>
            ))}
            {!shown.length && <p className="px-3 py-2.5 text-sm text-slate-600">{isLoading ? "Loading…" : term ? "No form matches." : "No forms yet."}</p>}
          </div>
          <p className="text-xs text-slate-600">{chosen ? `${chosen} of ${forms.length} chosen. The user sees only these forms and their responses.` : "Nothing chosen: the user will not see any form."}</p>
        </>
      )}
    </fieldset>
  );
}
