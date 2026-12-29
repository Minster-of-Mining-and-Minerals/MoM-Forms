"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Search, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { UserAvatar } from "@/components/common/UserAvatar";
import { useAddFormPersonMutation, useGetFormPeopleQuery, useRemoveFormPersonMutation } from "@/redux/api/formApi";
import { FormPerson } from "@/redux/types/form";

const roleText = (p: FormPerson) => p.roles.map((r) => r.replace(/_/g, " ")).join(", ") || "No role";

/** People tab: who may work with this form. What they may do in it comes from their role. */
export function FormPeople({ formId, formName, canEdit }: { formId: string; formName: string; canEdit: boolean }) {
  const { data, isLoading, isError } = useGetFormPeopleQuery(formId, { refetchOnMountOrArgChange: true });
  const [add, { isLoading: adding }] = useAddFormPersonMutation();
  const [remove, { isLoading: removing }] = useRemoveFormPersonMutation();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  if (isLoading) return <p className="p-6 text-center text-slate-600">Loading…</p>;
  if (isError || !data) return <p className="p-6 text-center text-red-600">Could not load the people of this form.</p>;

  const term = search.trim().toLowerCase();
  const matches = data.others.filter((p) => !term || `${p.full_name} ${p.email}`.toLowerCase().includes(term));

  const give = async (p: FormPerson) => {
    try {
      await add({ formId, userId: p.user_id }).unwrap();
      toast.success(`${p.full_name} can now work with this form.`);
      setOpen(false);
      setSearch("");
    } catch (e: any) {
      toast.error(e?.data?.message || "Could not add the person.");
    }
  };
  const take = async (p: FormPerson) => {
    if (!window.confirm(`Remove ${p.full_name} from “${formName}”? They will no longer see this form or its responses.`)) return;
    try {
      await remove({ formId, userId: p.user_id }).unwrap();
      toast.success(`${p.full_name} can no longer work with this form.`);
    } catch (e: any) {
      toast.error(e?.data?.message || "Could not remove the person.");
    }
  };

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-[1_1_260px]">
            <h2 className="font-semibold text-primary">People assigned to this form</h2>
            <p className="mt-1 text-sm text-slate-600">They see this form and its responses. Their role decides what they can do.</p>
          </div>
          {canEdit && (
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger asChild>
                <Button className="gap-2">
                  <UserPlus className="h-4 w-4" /> Add person
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-[min(340px,calc(100vw-2rem))] bg-white p-2">
                <div className="relative">
                  <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <Input value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search people" placeholder="Name or email" className="h-10 pl-9" />
                </div>
                <ul className="mt-2 max-h-64 overflow-y-auto">
                  {matches.map((p) => (
                    <li key={p.user_id}>
                      <button
                        type="button"
                        disabled={adding}
                        onClick={() => give(p)}
                        className="w-full rounded-md px-3 py-2 text-left text-sm hover:bg-primary/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary disabled:opacity-50"
                      >
                        <span className="block break-words font-medium text-slate-900">{p.full_name}</span>
                        <span className="block break-all text-xs text-slate-600">{p.email}</span>
                      </button>
                    </li>
                  ))}
                  {!matches.length && <li className="px-3 py-2 text-sm text-slate-600">{term ? "No one matches." : "Everyone is already added. Create new users on the Users page."}</li>}
                </ul>
              </PopoverContent>
            </Popover>
          )}
        </div>
        {data.assigned.length ? (
          <ul className="mt-4 divide-y divide-slate-200 border-t border-slate-200">
            {data.assigned.map((p) => (
              <PersonRow key={p.user_id} person={p}>
                {canEdit && (
                  <Button variant="outline" size="sm" disabled={removing} onClick={() => take(p)} aria-label={`Remove ${p.full_name}`} className="shrink-0 gap-1.5 text-red-700 hover:text-red-800">
                    <X className="h-4 w-4" /> <span className="hidden sm:inline">Remove</span>
                  </Button>
                )}
              </PersonRow>
            ))}
          </ul>
        ) : (
          <p className="mt-4 rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">No one is assigned. Only administrators see this form.</p>
        )}
      </section>

      {data.see_all.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <h2 className="font-semibold text-primary">Administrators</h2>
          <p className="mt-1 text-sm text-slate-600">Their role sees every form, so they can&apos;t be removed here.</p>
          <ul className="mt-4 divide-y divide-slate-200 border-t border-slate-200">
            {data.see_all.map((p) => (
              <PersonRow key={p.user_id} person={p} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function PersonRow({ person, children }: { person: FormPerson; children?: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 py-3">
      <UserAvatar name={person.full_name} className="h-9 w-9 shrink-0" textClassName="text-xs" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="break-words font-medium text-slate-900">
          {person.full_name}
          {!person.is_active && <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700">Inactive</span>}
        </p>
        <p className="break-all text-slate-600">{person.email}</p>
        <p className="text-slate-600 first-letter:uppercase">{roleText(person)}</p>
      </div>
      {children}
    </li>
  );
}
