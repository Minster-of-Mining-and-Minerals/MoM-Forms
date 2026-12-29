"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { usePermissions } from "@/hooks/usePermissions";
import { useCreateFormMutation, useGetFormsQuery } from "@/redux/api/formApi";
import { FormListItem } from "@/redux/types/form";
import { formatDateTime } from "@/utils/date";
import { orderForms, stripText } from "./formsListLogic";

/** Forms: one row each, open forms first, starting with the days left. */
export default function FormsList() {
  const router = useRouter();
  const { check } = usePermissions();
  const canCreate = check({ allPermissions: ["FORMS:CREATE"] });
  const seesAll = check({ allPermissions: ["FORMS:ALL"] });
  const { data: forms = [], isLoading, isError } = useGetFormsQuery(undefined, { refetchOnMountOrArgChange: true });
  const [creating, setCreating] = useState(false);

  if (isLoading) return <Loading01 />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-primary">Forms</h1>
        {canCreate && (
          <Button onClick={() => setCreating(true)} className="gap-2">
            <Plus className="h-4 w-4" /> New form
          </Button>
        )}
      </div>

      {isError ? (
        <p className="py-10 text-center text-red-600">Could not load the forms. Reload the page to try again.</p>
      ) : forms.length === 0 ? (
        <p className="py-10 text-center text-slate-600">{seesAll ? "No forms yet." : "No form is assigned to you yet. Ask your administrator."}{canCreate && (seesAll ? " Start with “New form”." : " You can also start your own with “New form”.")}</p>
      ) : (
        <ul className="space-y-3">
          {orderForms(forms).map((f) => (
            <FormRow key={f.form_id} form={f} />
          ))}
        </ul>
      )}

      <NewFormDialog open={creating} onClose={() => setCreating(false)} onCreated={(id) => router.push(`/forms/${id}`)} />
    </div>
  );
}

function FormRow({ form }: { form: FormListItem }) {
  const { check } = usePermissions();
  const canEdit = check({ allPermissions: ["FORMS:UPDATE"] });
  const canSeeResponses = check({ allPermissions: ["SUBMISSIONS:READ"] });
  const open = form.state === "open";
  const strip = stripText(form);
  const formPage = `/forms/${form.form_id}`;
  const showResponses = canSeeResponses && (open || form.submission_count > 0);
  // Open forms have both buttons; the others only the one that matters now
  const showEdit = open || !showResponses;

  return (
    <li className={`grid grid-cols-[92px_minmax(0,1fr)] overflow-hidden rounded-xl border bg-white sm:grid-cols-[132px_minmax(0,1fr)] ${open ? "border-primary" : "border-slate-200"}`}>
      <p className={`flex flex-col items-center justify-center px-2 py-3 text-center ${open ? "bg-primary text-white" : "bg-slate-200 text-primary"}`}>
        <strong className={open && strip.number ? "text-4xl leading-none tabular-nums text-golden-bright sm:text-5xl" : `text-lg leading-tight sm:text-xl ${open ? "text-golden-bright" : ""}`}>{strip.big}</strong>
        <span className="text-xs sm:text-sm">{strip.small}</span>
      </p>
      <div className={`flex flex-wrap items-center gap-x-6 gap-y-3 px-4 sm:px-6 ${open ? "py-4" : "py-3"}`}>
        <div className="min-w-0 flex-[1_1_240px]">
          <h2 className={`break-words font-bold leading-snug ${open ? "text-lg" : "text-base"}`}>
            <Link href={formPage} className="rounded text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              {form.name}
            </Link>
          </h2>
          {form.name_am && (
            <p lang="am" className="text-sm text-slate-600">
              {form.name_am}
            </p>
          )}
          {open && form.closes_at && <p className="mt-1 text-sm text-slate-600">Closes {formatDateTime(form.closes_at)}</p>}
        </div>
        <p className={open ? "text-sm text-slate-600 sm:text-right" : "text-slate-600"}>
          <strong className={`tabular-nums ${open ? "block text-3xl leading-tight text-primary" : "text-slate-900"}`}>{form.submission_count}</strong> {form.submission_count === 1 ? "response" : "responses"}
        </p>
        <div className={`flex flex-wrap gap-2 ${open ? "" : "sm:w-40"}`}>
          {showResponses && (
            <Button variant={open ? "default" : "outline"} className={open ? "" : "sm:w-full"} asChild>
              <Link href={`/responses?form=${form.form_id}`}>See responses</Link>
            </Button>
          )}
          {showEdit && (
            <Button variant="outline" className={open ? "" : "sm:w-full"} asChild>
              <Link href={formPage}>{!canEdit ? "See form" : open ? "Edit" : form.published ? "Edit form" : "Continue editing"}</Link>
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}

function NewFormDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const [createForm, { isLoading }] = useCreateFormMutation();
  const [name, setName] = useState("");
  const [nameAm, setNameAm] = useState("");
  const [code, setCode] = useState("");

  const save = async () => {
    if (name.trim().length < 3) return toast.error("Give the form a name.");
    try {
      const f = await createForm({ name: name.trim(), name_am: nameAm.trim() || null, code: code.trim() || null }).unwrap();
      toast.success("Form created. Add its sections and questions, then publish it.");
      setName("");
      setNameAm("");
      setCode("");
      onClose();
      onCreated(f.form_id);
    } catch (e: any) {
      toast.error(e?.data?.message || "Could not create the form.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New form</DialogTitle>
          <DialogDescription>It starts as an empty draft. Publish it when its questions are ready, then set the dates.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="nf-name">Name (English) *</Label>
            <Input id="nf-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Training application" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="nf-name-am">ስም (አማርኛ)</Label>
            <Input id="nf-name-am" lang="am" value={nameAm} onChange={(e) => setNameAm(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="nf-code">Code</Label>
            <Input id="nf-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. TRN-2027" className="max-w-48 font-mono" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button onClick={save} disabled={isLoading}>
            {isLoading ? "Creating…" : "Create form"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
