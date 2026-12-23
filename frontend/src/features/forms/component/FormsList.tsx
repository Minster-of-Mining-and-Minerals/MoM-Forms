"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { usePermissions } from "@/hooks/usePermissions";
import { useCreateFormMutation, useGetDailyResponsesQuery, useGetFormsQuery, useUpdateFormMutation } from "@/redux/api/formApi";
import { DailyCount, FormListItem } from "@/redux/types/form";
import { copyText } from "@/utils/copyText";
import { formatDate, formatDateTime } from "@/utils/date";
import { canReopen, groupForms, statusLine, timeUsed } from "./formsListLogic";

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Forms: the list by status on the left, the chosen form on the right. The chosen form is in the address (?form=). */
export default function FormsList() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { check } = usePermissions();
  const canCreate = check({ allPermissions: ["FORMS:CREATE"] });
  const { data: forms = [], isLoading, isError } = useGetFormsQuery(undefined, { refetchOnMountOrArgChange: true });
  const [creating, setCreating] = useState(false);
  const details = useRef<HTMLElement>(null);
  const picked = useRef(false);

  const groups = groupForms(forms);
  const selected = forms.find((f) => f.form_id === params.get("form")) ?? groups[0]?.forms[0];
  const selectedId = selected?.form_id;

  // On a phone the details are below the list: bring them into view after a tap
  useEffect(() => {
    if (!picked.current) return;
    picked.current = false;
    if (window.matchMedia("(max-width: 1023px)").matches) details.current?.scrollIntoView({ block: "start" });
  }, [selectedId]);

  if (isLoading) return <Loading01 />;

  const pick = (id: string) => {
    if (id === selectedId) return details.current?.scrollIntoView({ block: "nearest" });
    picked.current = true;
    router.replace(`${pathname}?form=${id}`, { scroll: false });
  };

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
      ) : !selected ? (
        <p className="py-10 text-center text-slate-600">No forms yet.{canCreate && " Start with “New form”."}</p>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(260px,350px)_minmax(0,1fr)]">
          <nav aria-label="Forms" className="space-y-4 rounded-2xl border border-slate-200 bg-white px-2 py-4 lg:max-h-[calc(100vh-11rem)] lg:overflow-y-auto">
            {groups.map((g) => (
              <section key={g.title}>
                <h2 className="mb-1 px-3 text-sm font-semibold text-primary">{g.title}</h2>
                <ul>
                  {g.forms.map((f) => {
                    const on = f.form_id === selectedId;
                    return (
                      <li key={f.form_id}>
                        <button
                          type="button"
                          aria-current={on ? "true" : undefined}
                          onClick={() => pick(f.form_id)}
                          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset ${on ? "bg-primary text-white focus-visible:ring-golden-bright" : "text-slate-900 hover:bg-slate-100 focus-visible:ring-primary"}`}
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block break-words font-semibold leading-snug">{f.name}</span>
                            <span className={`text-sm ${on ? "text-slate-200" : "text-slate-600"}`}>{statusLine(f)}</span>
                          </span>
                          <span className="text-lg font-bold tabular-nums">
                            {f.submission_count}
                            <span className="sr-only"> responses</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </nav>
          <section ref={details} aria-label="Chosen form" className="min-w-0 scroll-mt-20">
            <FormPanel key={selected.form_id} form={selected} />
          </section>
        </div>
      )}

      <NewFormDialog open={creating} onClose={() => setCreating(false)} onCreated={(id) => router.push(`/forms/${id}`)} />
    </div>
  );
}

/* =================== the chosen form =================== */
const goldButton = "bg-golden-bright font-semibold text-primary hover:bg-golden-bright/90";
const lineButton = "border border-white/50 bg-transparent text-white hover:bg-white/10 hover:text-white";

function FormPanel({ form }: { form: FormListItem }) {
  const { check } = usePermissions();
  const canEdit = check({ allPermissions: ["FORMS:UPDATE"] });
  const canSeeResponses = check({ allPermissions: ["SUBMISSIONS:READ"] });
  const [updateForm, { isLoading: saving }] = useUpdateFormMutation();
  const hasResponses = form.submission_count > 0;
  const isPublic = form.state === "open" || form.state === "not_open_yet";
  const address = `${window.location.host}/f/${form.slug}`;
  const responsesFirst = canSeeResponses && hasResponses;

  const copy = async () => {
    if (await copyText(`${window.location.origin}/f/${form.slug}`)) toast.success("Link copied.");
    else toast.error("Could not copy. Select the link and copy it.");
  };

  const setAccepting = async (accepting: boolean) => {
    if (!accepting && !window.confirm(`Close “${form.name}” now? Its link will show “page not found” until you reopen it.`)) return;
    try {
      await updateForm({ id: form.form_id, data: { accepting } }).unwrap();
      toast.success(accepting ? "The form is open again (within the dates)." : "Form closed. Its link now shows “page not found”.");
    } catch (e: any) {
      toast.error(e?.data?.message || "Could not change it.");
    }
  };

  return (
    <div className="space-y-6 rounded-2xl bg-primary p-5 text-white sm:p-7">
      <div className="flex items-start justify-between gap-5">
        <div className="min-w-0">
          <h2 className="break-words text-xl font-bold leading-snug sm:text-2xl">{form.name}</h2>
          {form.name_am && (
            <p lang="am" className="text-slate-200">
              {form.name_am}
            </p>
          )}
          {isPublic && <p className="mt-1 break-all text-sm text-golden-bright">{address}</p>}
        </div>
        <p className="shrink-0 text-right">
          <span className="block text-4xl font-bold leading-none tabular-nums text-golden-bright sm:text-5xl">{form.submission_count}</span>
          {form.submission_count === 1 ? "response" : "responses"}
        </p>
      </div>

      {hasResponses ? <DailyChart formId={form.form_id} /> : <p className="text-slate-200">{form.state === "open" ? "No responses yet. Share the link so people can fill the form." : "No responses yet."}</p>}

      <Dates form={form} />

      {form.published && form.draft && <p className="text-sm text-slate-200">Changes to the questions are saved as a draft and not published yet.</p>}

      <div className="flex flex-wrap gap-2">
        {responsesFirst && (
          <Button className={goldButton} asChild>
            <Link href={`/responses?form=${form.form_id}`}>See responses</Link>
          </Button>
        )}
        <Button className={responsesFirst ? lineButton : goldButton} asChild>
          <Link href={`/forms/${form.form_id}`}>{!canEdit ? "See form" : form.published ? "Edit form" : "Continue editing"}</Link>
        </Button>
        {isPublic && (
          <Button className={lineButton} onClick={copy}>
            Copy link
          </Button>
        )}
        {canEdit && isPublic && (
          <Button className={lineButton} onClick={() => setAccepting(false)} disabled={saving}>
            Close now
          </Button>
        )}
        {canEdit && canReopen(form) && (
          <Button className={lineButton} onClick={() => setAccepting(true)} disabled={saving}>
            Reopen
          </Button>
        )}
      </div>
    </div>
  );
}

/** When it opens and closes; while open, a bar of the time used. */
function Dates({ form }: { form: FormListItem }) {
  if (form.state === "not_published") return <p>{form.draft ? `Not published yet. The draft has ${plural(form.draft.summary.questions, "question")}.` : "Not published yet."}</p>;
  if (form.state === "inactive") return <p>Switched off. Turn it on again from “Edit form”.</p>;
  const used = form.state === "open" ? timeUsed(form) : null;
  const opened = form.opens_at ? `${form.state === "not_open_yet" ? "Opens" : "Opened"} ${formatDateTime(form.opens_at)}` : `Created ${formatDate(form.created_at)}`;
  const past = form.closes_at && Date.parse(form.closes_at) <= Date.now();
  return (
    <div className="space-y-2 text-sm">
      {used !== null && (
        <div aria-hidden className="h-2 overflow-hidden rounded-full bg-white/20">
          <div className="h-full rounded-full bg-golden-bright" style={{ width: `${used * 100}%` }} />
        </div>
      )}
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
        <span>{opened}</span>
        {(form.state === "open" || form.state === "closed") && <strong>{form.state === "closed" ? "Closed by hand" : form.closes_at ? statusLine(form) : ""}</strong>}
        <span>{form.closes_at ? `${past ? "Closed" : "Closes"} ${formatDateTime(form.closes_at)}` : "No closing date"}</span>
      </div>
    </div>
  );
}

/** Responses on each of 14 days: one gold bar a day with its number. */
function DailyChart({ formId }: { formId: string }) {
  const { data: days, isError } = useGetDailyResponsesQuery(formId, { refetchOnMountOrArgChange: true });
  if (isError) return <p className="text-slate-200">Could not load the responses of each day.</p>;
  if (!days) return <div className="h-60" aria-busy="true" />;
  if (!days.length) return null;
  const most = Math.max(1, ...days.map((d) => d.count));
  return (
    <figure>
      <figcaption className="mb-3">
        Responses each day, {formatDate(days[0].day)} to {formatDate(days[days.length - 1].day)}
      </figcaption>
      <ol className="flex gap-1 sm:gap-1.5">
        {days.map((d) => (
          <li key={d.day} title={`${formatDate(d.day)}: ${plural(d.count, "response")}`} className="min-w-0 flex-1 text-center text-xs tabular-nums sm:text-sm">
            <span className="sr-only">{`${formatDate(d.day)}: ${plural(d.count, "response")}`}</span>
            <span aria-hidden className="block">
              <span className="flex h-44 flex-col justify-end border-b border-white/30">
                <span className={d.count ? "" : "text-slate-300"}>{d.count}</span>
                <span className="mx-auto w-full max-w-10 rounded-t bg-golden-bright" style={{ height: `${(d.count / most) * 85}%` }} />
              </span>
              <span className="mt-1 block text-slate-200">{Number(d.day.slice(8))}</span>
            </span>
          </li>
        ))}
      </ol>
    </figure>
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
