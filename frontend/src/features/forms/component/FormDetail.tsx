"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { QRCodeCanvas } from "qrcode.react";
import { ArrowLeft, Download, Edit, ExternalLink, Power, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { usePermissions } from "@/hooks/usePermissions";
import { useBreadcrumbTitleEffect } from "@/hooks/useBreadcrumbTitleEffect";
import {
  useCreateDraftMutation,
  useDeleteFormMutation,
  useDiscardDraftMutation,
  useGetFormByIdQuery,
  useGetFormVersionQuery,
  useUpdateFormMutation,
} from "@/redux/api/formApi";
import { FormDetail as FormDetailType, FormSettings, VERSION_STATUS_LABEL } from "@/redux/types/form";
import { copyText } from "@/utils/copyText";
import { formatDate, formatDateTime } from "@/utils/date";
import { FormEditor } from "./FormEditor";
import { FormPeople } from "./FormPeople";
import { FormRenderer } from "./FormRenderer";
import { textareaClass } from "./FormEditorParts";
import { closedPageEnds, stripText } from "./formsListLogic";
import { Language } from "./formLogic";

type Tab = "settings" | "questions" | "versions" | "people";

/** "2026-12-24T05:30:00Z" → "2026-12-24T08:30" (the box shows Ethiopia time) */
const toLocalInput = (iso: string | null) => (iso ? new Date(Date.parse(iso) + 3 * 3600e3).toISOString().slice(0, 16) : "");
/** "2026-12-24T08:30" (Ethiopia time) → ISO UTC */
const fromLocalInput = (v: string) => (v ? new Date(`${v}:00+03:00`).toISOString() : null);

export default function FormDetail() {
  const { formId } = useParams<{ formId: string }>();
  const router = useRouter();
  const { check } = usePermissions();
  const canEdit = check({ allPermissions: ["FORMS:UPDATE"] });
  const canPublish = check({ allPermissions: ["FORMS:PUBLISH"] });
  const canDelete = check({ allPermissions: ["FORMS:DELETE"] });
  const canSeePeople = check({ allPermissions: ["USERS:READ"] });
  const canEditPeople = check({ allPermissions: ["USERS:UPDATE"] });
  const canSeeResponses = check({ allPermissions: ["SUBMISSIONS:READ"] });

  const { data: form, isLoading, isError } = useGetFormByIdQuery(formId, { skip: !formId });
  useBreadcrumbTitleEffect(form?.name, formId);
  const [createDraft, { isLoading: startingDraft }] = useCreateDraftMutation();
  const [discardDraft, { isLoading: discarding }] = useDiscardDraftMutation();
  const [updateForm, { isLoading: saving }] = useUpdateFormMutation();
  const [deleteForm] = useDeleteFormMutation();
  const [tab, setTab] = useState<Tab>("settings");
  const [editing, setEditing] = useState(false);

  if (isLoading) return <Loading01 />;
  if (isError || !form) return <div className="p-8 text-center text-red-600">Form not found.</div>;

  if (editing && form.draft) {
    return <FormEditor key={form.draft.version_id} form={form} canPublish={canPublish} onExit={() => setEditing(false)} />;
  }

  const strip = stripText(form);
  const isPublic = form.state === "open" || form.state === "not_open_yet";
  const publicUrl = typeof window !== "undefined" ? `${window.location.origin}/f/${form.slug}` : `/f/${form.slug}`;

  const edit = async () => {
    if (!form.draft) {
      try {
        await createDraft(form.form_id).unwrap();
      } catch (e: any) {
        return toast.error(e?.data?.message || "Could not start a new version.");
      }
    }
    setEditing(true);
  };

  const copy = async () => {
    if (await copyText(publicUrl)) toast.success("Link copied.");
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

  const remove = async () => {
    if (!window.confirm(`Delete “${form.name}”? This can't be undone.`)) return;
    try {
      await deleteForm(form.form_id).unwrap();
      toast.success("Form deleted.");
      router.push("/forms");
    } catch (e: any) {
      toast.error(e?.data?.message || "Could not delete the form.");
    }
  };

  const tabs: { key: Tab; label: string }[] = [
    { key: "settings", label: "Settings" },
    { key: "questions", label: "Questions" },
    { key: "versions", label: `Versions (${form.versions.length})` },
    ...(canSeePeople ? [{ key: "people" as const, label: "People" }] : []),
  ];

  return (
    <div className="space-y-4">
      <Link href="/forms" className="inline-flex items-center gap-1.5 rounded text-sm font-semibold text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <ArrowLeft className="h-4 w-4" /> Back to forms
      </Link>

      {/* ---------- header: starts with the same strip as the form's row on the Forms page ---------- */}
      <header className="grid overflow-hidden rounded-2xl bg-primary text-white sm:grid-cols-[150px_minmax(0,1fr)]">
        <p className="flex items-baseline justify-center gap-2 bg-black/25 px-3 py-3 text-center sm:flex-col sm:items-center sm:gap-0.5">
          <strong className={`leading-none text-golden-bright ${strip.number ? "text-4xl tabular-nums sm:text-6xl" : "text-2xl"}`}>{strip.big}</strong>
          <span>{strip.small}</span>
        </p>
        <div className="space-y-4 p-5 sm:px-6">
          <div className="flex items-start justify-between gap-5">
            <div className="min-w-0">
              <h1 className="break-words text-xl font-bold leading-snug sm:text-2xl">{form.name}</h1>
              {form.name_am && (
                <p lang="am" className="text-slate-200">
                  {form.name_am}
                </p>
              )}
              <p className="mt-1 text-sm text-slate-200">{headerLine(form)}</p>
            </div>
            <p className="shrink-0 text-right">
              <strong className="block text-4xl leading-none tabular-nums text-golden-bright sm:text-5xl">{form.submission_count}</strong>
              {form.submission_count === 1 ? "response" : "responses"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canSeeResponses && (
              <Button className={goldButton} asChild>
                <Link href={`/responses?form=${form.form_id}`}>See responses</Link>
              </Button>
            )}
            {canEdit && (
              <Button className={canSeeResponses ? lineButton : goldButton} onClick={edit} disabled={startingDraft}>
                {form.draft ? "Continue editing" : "Edit questions"}
              </Button>
            )}
            <Button className={lineButton} onClick={copy}>
              Copy link
            </Button>
            {canEdit && form.published && (isPublic || !form.accepting) && (
              <Button className={lineButton} onClick={() => setAccepting(!form.accepting)} disabled={saving}>
                {form.accepting ? "Close now" : "Reopen"}
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* ---------- tabs ---------- */}
      <div role="tablist" className="flex overflow-x-auto border-b border-slate-300">
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`shrink-0 border-b-[3px] px-2 py-2.5 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:px-5 sm:text-base ${tab === t.key ? "border-primary text-primary" : "border-transparent text-slate-600 hover:text-slate-900"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "settings" && (
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <div className="space-y-4">
            <Settings form={form} canEdit={canEdit} save={(data) => updateForm({ id: form.form_id, data }).unwrap()} saving={saving} />
          </div>
          <aside className="space-y-4">
            <PublicLink url={publicUrl} slug={form.slug} published={!!form.published} closed={closedNote(form)} />
            {canEdit && (
              <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
                <h2 className="font-semibold text-primary">Form status</h2>
                <p className="text-sm text-slate-600">{form.is_active ? "Active: the page follows the dates above and “Close now”." : "Deactivated: the link shows “page not found”, whatever the dates."}</p>
                <Button
                  variant="outline"
                  className="w-full gap-2"
                  disabled={saving}
                  onClick={() => updateForm({ id: form.form_id, data: { is_active: !form.is_active } }).unwrap().then(() => toast.success(form.is_active ? "Form deactivated." : "Form activated."), (e) => toast.error(e?.data?.message || "Could not change it."))}
                >
                  <Power className="h-4 w-4" /> {form.is_active ? "Deactivate (hide the page)" : "Activate"}
                </Button>
                {canDelete && form.submission_count === 0 && (
                  <Button variant="outline" className="w-full gap-2 text-red-600 hover:text-red-700" onClick={remove}>
                    <Trash2 className="h-4 w-4" /> Delete form
                  </Button>
                )}
              </section>
            )}
          </aside>
        </div>
      )}

      {tab === "questions" && <QuestionsTab form={form} canEdit={canEdit} onEdit={edit} onDiscard={async () => {
        if (!window.confirm("Discard the draft and its changes?")) return;
        try {
          await discardDraft(form.form_id).unwrap();
          toast.success("Draft discarded.");
        } catch (e: any) {
          toast.error(e?.data?.message || "Could not discard the draft.");
        }
      }} discarding={discarding} />}

      {tab === "versions" && <VersionsTab form={form} />}

      {tab === "people" && canSeePeople && <FormPeople formId={form.form_id} formName={form.name} canEdit={canEditPeople} />}
    </div>
  );
}

const goldButton = "bg-golden-bright font-semibold text-primary hover:bg-golden-bright/90";
const lineButton = "border border-white/50 bg-transparent text-white hover:bg-white/10 hover:text-white";

/** What the link of a closed form shows now. */
function closedNote(form: FormDetailType): string | null {
  if (!["closed", "ended", "inactive"].includes(form.state)) return null;
  const ends = form.state === "ended" ? closedPageEnds(form.closes_at, form.closed_page_days) : null;
  return ends && ends > Date.now()
    ? `The form is closed: the link shows “This form is closed” until ${formatDateTime(new Date(ends).toISOString())}, then “page not found”.`
    : "The form is closed: the link shows “page not found”.";
}

/** The small line under the form's name: its dates, then its version. */
function headerLine(form: FormDetailType): string {
  const parts: string[] = [];
  if (form.state === "not_open_yet") parts.push(`Opens ${formatDateTime(form.opens_at)}.`);
  const closing = { ended: "Closed", open: "Closes", not_open_yet: "Closes", not_published: "Closes", closed: "Closing date", inactive: "Closing date" }[form.state];
  if (form.closes_at) parts.push(`${closing} ${formatDateTime(form.closes_at)}.`);
  if (form.published) parts.push(`Version ${form.published.version_number}${form.draft ? ", with changes not published yet" : ""}.`);
  if (form.code) parts.push(`Code ${form.code}.`);
  return parts.join(" ");
}

/* =================== settings: texts, dates, duplicate rule =================== */
function Settings({ form, canEdit, save, saving }: { form: FormDetailType; canEdit: boolean; save: (d: Partial<FormSettings>) => Promise<unknown>; saving: boolean }) {
  const initial = useMemo(
    () => ({
      name: form.name,
      name_am: form.name_am ?? "",
      code: form.code ?? "",
      description: form.description ?? "",
      description_am: form.description_am ?? "",
      opens_at: toLocalInput(form.opens_at),
      closes_at: toLocalInput(form.closes_at),
      show_countdown: form.show_countdown,
      closed_page_days: String(form.closed_page_days),
      unique_field_key: form.unique_field_key ?? "",
      success_message: form.success_message ?? "",
      success_message_am: form.success_message_am ?? "",
    }),
    [form],
  );
  const [v, setV] = useState(initial);
  useEffect(() => setV(initial), [initial]);
  type TextKey = Exclude<keyof typeof v, "show_countdown">;
  const set = (k: TextKey, value: string) => setV((cur) => ({ ...cur, [k]: value }));
  const changed = JSON.stringify(v) !== JSON.stringify(initial);

  const closedDays = /^\d{1,3}$/.test(v.closed_page_days.trim()) ? Number(v.closed_page_days) : NaN;
  const daysOk = closedDays >= 0 && closedDays <= 365;
  const closesIso = fromLocalInput(v.closes_at);
  const pageEnds = daysOk ? closedPageEnds(closesIso, closedDays) : null;

  // Questions that can be the "one response per …" rule
  const def = (form.published ?? form.draft)?.definition;
  const uniqueChoices = (def?.sections ?? []).flatMap((s) => s.fields).filter((f) => ["phone", "email", "text"].includes(f.type));

  const submit = async () => {
    if (v.name.trim().length < 3) return toast.error("Give the form a name.");
    if (v.opens_at && v.closes_at && v.closes_at <= v.opens_at) return toast.error("The closing time must be after the opening time.");
    if (!daysOk) return toast.error("Enter the days to show “This form is closed”, from 0 to 365.");
    try {
      await save({
        name: v.name.trim(),
        name_am: v.name_am.trim() || null,
        code: v.code.trim() || null,
        description: v.description.trim() || null,
        description_am: v.description_am.trim() || null,
        opens_at: fromLocalInput(v.opens_at),
        closes_at: fromLocalInput(v.closes_at),
        show_countdown: v.show_countdown,
        closed_page_days: closedDays,
        unique_field_key: v.unique_field_key || null,
        success_message: v.success_message.trim() || null,
        success_message_am: v.success_message_am.trim() || null,
      });
      toast.success("Saved.");
    } catch (e: any) {
      toast.error(e?.data?.message || "Could not save.");
    }
  };

  const field = (k: TextKey, label: string, opts: { am?: boolean; long?: boolean; placeholder?: string } = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`fs-${k}`}>{label}</Label>
      {opts.long ? (
        <textarea id={`fs-${k}`} lang={opts.am ? "am" : undefined} rows={3} className={textareaClass} value={v[k]} onChange={(e) => set(k, e.target.value)} disabled={!canEdit} placeholder={opts.placeholder} />
      ) : (
        <Input id={`fs-${k}`} lang={opts.am ? "am" : undefined} value={v[k]} onChange={(e) => set(k, e.target.value)} disabled={!canEdit} placeholder={opts.placeholder} />
      )}
    </div>
  );

  return (
    <>
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="font-semibold text-primary">Opening and closing (Ethiopia time)</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="fs-opens">Opens</Label>
            <Input id="fs-opens" type="datetime-local" value={v.opens_at} onChange={(e) => set("opens_at", e.target.value)} disabled={!canEdit} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fs-closes">Closes</Label>
            <Input id="fs-closes" type="datetime-local" value={v.closes_at} onChange={(e) => set("closes_at", e.target.value)} disabled={!canEdit} />
          </div>
        </div>
        <p className="text-xs text-slate-500">Leave a box empty for no limit. Before opening, the page says when it opens.</p>
        <div className="space-y-2">
          <Label htmlFor="fs-closed-days">After closing, show “This form is closed” for</Label>
          <div className="flex items-center gap-2.5">
            <Input
              id="fs-closed-days"
              type="number"
              inputMode="numeric"
              min={0}
              max={365}
              value={v.closed_page_days}
              onChange={(e) => set("closed_page_days", e.target.value)}
              disabled={!canEdit}
              aria-describedby="fs-closed-days-note"
              aria-invalid={!daysOk}
              className="w-24"
            />
            <span className="text-sm">{closedDays === 1 ? "day" : "days"}</span>
          </div>
          {closesIso && pageEnds ? (
            <ol className="grid gap-3 pt-1 text-sm sm:auto-cols-fr sm:grid-flow-col">
              <li className="border-t-4 border-primary pt-1.5">
                <strong className="block">Form open</strong>until {formatDateTime(closesIso)}
              </li>
              {closedDays > 0 && (
                <li className="border-t-4 border-golden-bright pt-1.5">
                  <strong className="block">“This form is closed”</strong>until {formatDateTime(new Date(pageEnds).toISOString())}
                </li>
              )}
              <li className="border-t-4 border-slate-400 pt-1.5">
                <strong className="block">Page not found</strong>after that
              </li>
            </ol>
          ) : null}
          <p id="fs-closed-days-note" className={`text-xs ${!daysOk || (closedDays > 0 && !closesIso) ? "font-medium text-amber-800" : "text-slate-500"}`}>
            {!daysOk ? "Enter a number from 0 to 365." : closedDays > 0 && !closesIso ? "Set a closing time above, or the form never closes by itself." : "0 days: “page not found” as soon as the form closes. “Close now” always shows “page not found” at once."}
          </p>
        </div>
        <div className="flex items-start gap-3">
          <button
            type="button"
            role="switch"
            id="fs-countdown"
            aria-checked={v.show_countdown}
            aria-describedby="fs-countdown-note"
            disabled={!canEdit}
            onClick={() => setV((cur) => ({ ...cur, show_countdown: !cur.show_countdown }))}
            className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50 ${v.show_countdown ? "bg-primary" : "bg-slate-400"}`}
          >
            <span aria-hidden className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${v.show_countdown ? "translate-x-5" : ""}`} />
          </button>
          <div>
            <Label htmlFor="fs-countdown">Show a countdown on the form page</Label>
            <p id="fs-countdown-note" className={`mt-1 text-xs ${v.show_countdown && !v.opens_at && !v.closes_at ? "font-medium text-amber-800" : "text-slate-500"}`}>
              {v.show_countdown && !v.opens_at && !v.closes_at ? "Set an opening or closing time above, or there is nothing to count down to." : "People see the time left until the form opens or closes."}
            </p>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="fs-unique">One response per…</Label>
          <select id="fs-unique" className="h-9 w-full rounded-md border border-input bg-white px-2 text-sm sm:w-80" value={v.unique_field_key} onChange={(e) => set("unique_field_key", e.target.value)} disabled={!canEdit || (form.submission_count > 0 && !!form.unique_field_key)}>
            <option value="">No duplicate check</option>
            {uniqueChoices.map((f) => (
              <option key={f.key} value={f.key}>
                {f.label || f.label_am} ({f.key})
              </option>
            ))}
          </select>
          {form.submission_count > 0 && form.unique_field_key && <p className="text-xs text-slate-500">Fixed: responses have already been sent.</p>}
        </div>
      </section>

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="font-semibold text-primary">Texts on the form page</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {field("name", "Name (English) *")}
          {field("name_am", "ስም (አማርኛ)", { am: true })}
          {field("description", "Introduction (English)", { long: true })}
          {field("description_am", "መግቢያ (አማርኛ)", { am: true, long: true })}
          {field("success_message", "After sending (English)", { long: true, placeholder: "Thank you for your submission." })}
          {field("success_message_am", "ከተላከ በኋላ (አማርኛ)", { am: true, long: true })}
          {field("code", "Code")}
        </div>
      </section>

      {canEdit && changed && (
        <div className="sticky bottom-3 z-10 flex justify-end">
          <Button className="gap-2 shadow-lg" onClick={submit} disabled={saving}>
            <Save className="h-4 w-4" /> {saving ? "Saving…" : "Save changes"}
          </Button>
        </div>
      )}
    </>
  );
}

/* =================== the public link and its QR code =================== */
function PublicLink({ url, slug, published, closed }: { url: string; slug: string; published: boolean; closed: string | null }) {
  const downloadQr = () => {
    const canvas = document.getElementById("form-qr") as HTMLCanvasElement | null;
    if (!canvas) return;
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `form-${slug}-qr.png`;
    a.click();
  };
  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="font-semibold text-primary">Public link</h2>
      {closed && <p className="rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-700">{closed}</p>}
      {!published && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">Publish the questions first; until then the link shows “not found”.</p>}
      <div className="flex flex-col items-center gap-3 text-center">
        <QRCodeCanvas id="form-qr" value={url} size={176} marginSize={1} />
        <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 break-all rounded font-semibold text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          {url.replace(/^https?:\/\//, "")} <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-label="Opens in a new tab" />
        </a>
        <Button variant="outline" className="gap-2" onClick={downloadQr}>
          <Download className="h-4 w-4" /> Save QR code
        </Button>
      </div>
    </section>
  );
}

/* =================== questions (read-only preview) =================== */
function QuestionsTab({ form, canEdit, onEdit, onDiscard, discarding }: { form: FormDetailType; canEdit: boolean; onEdit: () => void; onDiscard: () => void; discarding: boolean }) {
  const [which, setWhich] = useState<"published" | "draft">(form.published ? "published" : "draft");
  const [language, setLanguage] = useState<Language>("en");
  const version = which === "draft" ? form.draft : form.published;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {form.published && form.draft && (
          <div className="flex rounded-lg border bg-white p-0.5 text-sm">
            {(["published", "draft"] as const).map((w) => (
              <button key={w} type="button" onClick={() => setWhich(w)} className={`rounded-md px-3 py-1 ${which === w ? "bg-primary text-white" : "text-slate-600"}`}>
                {w === "published" ? `Current (v${form.published!.version_number})` : `Draft (v${form.draft!.version_number})`}
              </button>
            ))}
          </div>
        )}
        <select aria-label="Language" className="h-8 rounded-md border bg-white px-2 text-sm" value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
          <option value="en">English</option>
          <option value="am">አማርኛ</option>
        </select>
        <span className="flex-1" />
        {canEdit && form.draft && form.published && (
          <Button variant="outline" size="sm" onClick={onDiscard} disabled={discarding}>
            Discard draft
          </Button>
        )}
        {canEdit && (
          <Button size="sm" className="gap-1" onClick={onEdit}>
            <Edit className="h-3.5 w-3.5" /> Edit
          </Button>
        )}
      </div>
      <div className="mx-auto max-w-2xl">
        {version ? <FormRenderer definition={version.definition} answers={{}} language={language} previewMode /> : <p className="py-10 text-center text-sm text-slate-500">No questions yet.</p>}
      </div>
    </div>
  );
}

/* =================== versions =================== */
function VersionsTab({ form }: { form: FormDetailType }) {
  const [open, setOpen] = useState<string | null>(null);
  const { data: version, isFetching } = useGetFormVersionQuery({ formId: form.form_id, versionId: open ?? "" }, { skip: !open });
  return (
    <div className="space-y-3">
      <ul className="divide-y rounded-xl border border-slate-200 bg-white">
        {form.versions.map((v) => (
          <li key={v.version_id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
            <span className="font-semibold text-slate-900">Version {v.version_number}</span>
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${v.status === "published" ? "bg-green-100 text-green-800" : v.status === "draft" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}>
              {VERSION_STATUS_LABEL[v.status]}
            </span>
            <span className="text-slate-500">{v.summary.questions} questions</span>
            <span className="text-slate-500">{v.published_at ? `published ${formatDateTime(v.published_at)}` : `changed ${formatDate(v.updated_at)}`}</span>
            {v.change_note && <span className="basis-full text-slate-600">{v.change_note}</span>}
            <span className="flex-1" />
            <Button variant="ghost" size="sm" onClick={() => setOpen(open === v.version_id ? null : v.version_id)}>
              {open === v.version_id ? "Hide" : "View"}
            </Button>
          </li>
        ))}
      </ul>
      {open && (
        <div className="mx-auto max-w-2xl">
          {isFetching || !version ? <Loading01 /> : <FormRenderer definition={version.definition} answers={{}} language="en" previewMode />}
        </div>
      )}
    </div>
  );
}
