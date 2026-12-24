"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  AlignLeft,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Calendar,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  CircleDot,
  ClipboardPaste,
  Copy,
  GitBranch,
  Hash,
  type LucideIcon,
  Mail,
  MousePointerClick,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  Smartphone,
  Trash2,
  Type,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useSidebar } from "@/components/ui/sidebar";
import { usePublishDraftMutation, useSaveDraftMutation } from "@/redux/api/formApi";
import { FIELD_TYPE_LABEL, FieldType, FormDefinition, FormDetail, FormField, } from "@/redux/types/form";
import { clearConditionsOn, conditionText, defaultsFor, definitionProblems, dependentsOf, nameNewQuestions, Selection, toSave } from "./editorLogic";
import { FieldSettings } from "./FieldSettings";
import { FormRenderer } from "./FormRenderer";
import { SectionSettings, textareaClass } from "./FormEditorParts";
import { Answers, Language, allFieldKeys, keyFromLabel } from "./formLogic";

interface Props {
  form: FormDetail;
  canPublish: boolean;
  /** Leave the editor (after publishing, or on Back) */
  onExit: () => void;
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const ETHIOPIC = /[ሀ-᎟ⶀ-⷟]/;
const AUTOSAVE_MS = 2500;
const HISTORY_LIMIT = 50;
/** Typing in one box within this time is one step for Undo */
const TYPING_MS = 1500;

const PALETTE: { group: string; items: { type: FieldType; icon: LucideIcon }[] }[] = [
  {
    group: "Text and numbers",
    items: [
      { type: "text", icon: Type },
      { type: "long_text", icon: AlignLeft },
      { type: "number", icon: Hash },
      { type: "email", icon: Mail },
      { type: "phone", icon: Phone },
      { type: "date", icon: Calendar },
    ],
  },
  {
    group: "Choices",
    items: [
      { type: "select", icon: CircleDot },
      { type: "checkboxes", icon: CheckSquare },
    ],
  },
  {
    group: "Files and agreement",
    items: [
      { type: "file", icon: Upload },
      { type: "consent", icon: ShieldCheck },
    ],
  },
];
const TYPE_ICON = Object.fromEntries(PALETTE.flatMap((g) => g.items.map((i) => [i.type, i.icon]))) as Record<FieldType, LucideIcon>;

/** Translations still missing (the form can be saved without them). */
const missingAmharic = (f: FormField) =>
  !f.label_am?.trim() || (f.options ?? []).some((o) => !o.label_am?.trim()) || (f.type === "consent" && !f.text_am?.trim());

const panelClass = "rounded-xl border border-slate-200 bg-white";
/** Side panels stay in view and scroll on their own */
const sidePanelClass = "lg:sticky lg:top-[9.25rem] lg:max-h-[calc(100dvh-10rem)] lg:overflow-y-auto";

/** Form builder: question types and sections on the left, the form in the middle, settings of the selected item (or the preview) on the right. */
export function FormEditor({ form, canPublish, onExit }: Props) {
  const [def, setDef] = useState<FormDefinition>(() => clone(form.draft!.definition));
  const defRef = useRef(def);
  const [changeNote, setChangeNote] = useState(form.draft?.change_note ?? "");
  const [dirty, setDirty] = useState(false);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "unsaved" | "error">("saved");
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  /** Counts changes, so a save that finishes late doesn't mark newer changes as saved */
  const revision = useRef(0);
  const history = useRef<FormDefinition[]>([]);
  const [historySize, setHistorySize] = useState(0);
  const lastChange = useRef({ tag: "", at: 0 });

  const [selection, setSelection] = useState<Selection>(null);
  const [activeSection, setActiveSection] = useState<string | null>(def.sections[0]?.key ?? null);
  const [tab, setTab] = useState<"settings" | "preview">("settings");
  /** Small screens: the right panel opens over the form */
  const [panelOpen, setPanelOpen] = useState(false);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (panel.current) panel.current.scrollTop = 0;
  }, [tab, selection?.key]);
  /** The item just added: its text box gets the cursor */
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [pasteInto, setPasteInto] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  /** Questions added in this sitting: named after their text (see nameNewQuestions) */
  const fresh = useRef(new Set<string>());
  const publishedKeys = useMemo(() => (form.published ? allFieldKeys(form.published.definition) : new Set<string>()), [form.published]);

  const [saveDraft] = useSaveDraftMutation();

  // The builder needs the width: fold the menu while it is open
  const { open: menuOpen, setOpen: setMenuOpen } = useSidebar();
  const menu = useRef({ wasOpen: menuOpen, setMenuOpen });
  menu.current.setMenuOpen = setMenuOpen;
  useEffect(() => {
    const m = menu.current;
    if (!m.wasOpen) return;
    m.setMenuOpen(false);
    return () => m.setMenuOpen(true);
  }, []);

  const put = useCallback((next: FormDefinition) => {
    defRef.current = next;
    revision.current += 1;
    setDef(next);
    setDirty(true);
    setSaveState("unsaved");
  }, []);

  /** Every change goes through here: remembered for Undo, marks the form unsaved. `tag`: typing in one box. */
  const update = useCallback(
    (fn: (d: FormDefinition) => void, tag = "") => {
      const now = Date.now();
      const typing = !!tag && tag === lastChange.current.tag && now - lastChange.current.at < TYPING_MS;
      lastChange.current = { tag, at: now };
      if (!typing) {
        history.current = [...history.current.slice(-(HISTORY_LIMIT - 1)), defRef.current];
        setHistorySize(history.current.length);
      }
      const next = clone(defRef.current);
      fn(next);
      put(next);
    },
    [put],
  );

  const undo = () => {
    const prev = history.current.pop();
    setHistorySize(history.current.length);
    lastChange.current = { tag: "", at: 0 };
    if (prev) put(prev);
  };

  // ---------- selection ----------
  const nameQuestions = (target?: string) => {
    const next = nameNewQuestions(defRef.current, fresh.current, publishedKeys, [target, form.unique_field_key]);
    if (next !== defRef.current) put(next);
  };
  const select = (next: Selection, sectionKey?: string, added = false) => {
    nameQuestions(next?.key);
    setSelection(next);
    setJustAdded(added && next ? next.key : null);
    if (next) {
      setTab("settings");
      setPanelOpen(true);
    }
    if (sectionKey) setActiveSection(sectionKey);
  };

  const selected = useMemo(() => {
    if (!selection) return null;
    for (const [si, s] of def.sections.entries()) {
      if (selection.kind === "section") {
        if (s.key === selection.key) return { kind: "section" as const, si, section: s };
      } else {
        const fi = s.fields.findIndex((f) => f.key === selection.key);
        if (fi >= 0) return { kind: "field" as const, si, fi, section: s, field: s.fields[fi] };
      }
    }
    return null; // deleted, or taken back with Undo
  }, [selection, def]);

  const jumpTo = (elementId: string, sectionKey?: string) => {
    if (sectionKey)
      setCollapsed((c) => {
        const n = new Set(c);
        n.delete(sectionKey);
        return n;
      });
    setTimeout(() => document.getElementById(elementId)?.scrollIntoView({ behavior: "smooth", block: elementId.startsWith("s-") ? "start" : "center" }), 50);
  };
  const goTo = (kind: "field" | "section", key: string) => {
    const s = defRef.current.sections.find((x) => (kind === "section" ? x.key === key : x.fields.some((f) => f.key === key)));
    if (!s) return;
    select({ kind, key }, s.key);
    jumpTo(`${kind === "field" ? "q" : "s"}-${key}`, kind === "field" ? s.key : undefined);
  };

  // ---------- saving ----------
  const problems = useMemo(() => definitionProblems(def), [def]);
  const problemsOf = (kind: "field" | "section", key: string) => problems.filter((p) => p.kind === kind && p.key === key).map((p) => p.text);

  const saveNow = useCallback(async () => {
    const at = revision.current;
    setSaveState("saving");
    try {
      await saveDraft({ id: form.form_id, definition: toSave(defRef.current), change_note: changeNote.trim() || null }).unwrap();
      setServerErrors([]);
      if (at === revision.current) {
        setDirty(false);
        setSaveState("saved");
      } else setSaveState("unsaved");
      return true;
    } catch (e: any) {
      setSaveState("error");
      setServerErrors(e?.data?.errors || [e?.data?.message || "Could not save."]);
      return false;
    }
  }, [saveDraft, form.form_id, changeNote]);

  // Saves by itself shortly after the last change; an unfinished question waits until it is filled in
  useEffect(() => {
    if (!dirty || problems.length) return;
    const t = setTimeout(saveNow, AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [dirty, def, changeNote, problems, saveNow]);

  // Warn before closing the tab with unsaved changes
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  /** Before leaving or publishing: nothing may be half finished. */
  const finished = () => {
    const [first] = definitionProblems(defRef.current);
    if (!first) return true;
    goTo(first.kind, first.key);
    toast.error(`${first.text}, or delete it.`);
    return false;
  };
  const exit = async () => {
    if (dirty) {
      if (!finished()) return;
      nameQuestions();
      if (!(await saveNow())) return;
    }
    onExit();
  };
  const review = () => {
    if (!finished()) return;
    nameQuestions();
    setReviewing(true);
  };

  // ---------- derived ----------
  const counts = useMemo(() => {
    const fields = def.sections.flatMap((s) => s.fields);
    return {
      sections: def.sections.length,
      questions: fields.length,
      missingAmharic: fields.filter(missingAmharic).length + def.sections.filter((s) => !s.title_am?.trim()).length,
    };
  }, [def]);

  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q.length < 2) return [];
    return def.sections
      .flatMap((section) => section.fields.map((field) => ({ section, field })))
      .filter(({ field: f }) => (f.label ?? "").toLowerCase().includes(q) || (f.label_am ?? "").includes(search.trim()))
      .slice(0, 8);
  }, [search, def]);

  /** Choice questions before (si, fi) — what a condition may use. */
  const sourcesBefore = (si: number, fi: number) => def.sections.slice(0, si + 1).flatMap((s, i) => (i === si ? s.fields.slice(0, fi) : s.fields)).filter((f) => f.type === "select");

  // ---------- actions ----------
  const takenKeys = () => new Set([...allFieldKeys(defRef.current), ...publishedKeys]);

  const addSection = () => {
    const key = keyFromLabel(`section ${def.sections.length + 1}`, new Set(def.sections.map((s) => s.key)), "section");
    update((d) => d.sections.push({ key, title: "", title_am: "", number: String(d.sections.length + 1), fields: [] }));
    select({ kind: "section", key }, key, true);
    jumpTo(`s-${key}`);
  };

  /** Adds below the selected question, or at the end of the section being worked on. */
  const addQuestion = (type: FieldType) => {
    const key = keyFromLabel(`new ${type}`, takenKeys());
    fresh.current.add(key);
    const field: FormField = { key, type, label: "", label_am: "", required: true, ...defaultsFor(type) };
    let sectionKey = selected?.section.key ?? activeSection;
    if (!def.sections.some((s) => s.key === sectionKey)) sectionKey = def.sections.at(-1)?.key ?? null;
    update((d) => {
      if (!sectionKey) {
        sectionKey = "general";
        d.sections.push({ key: sectionKey, title: "General information", title_am: "አጠቃላይ መረጃ", number: "1", fields: [] });
      }
      const s = d.sections.find((x) => x.key === sectionKey)!;
      const after = selected?.kind === "field" ? s.fields.findIndex((f) => f.key === selected.field.key) : -1;
      s.fields.splice(after >= 0 ? after + 1 : s.fields.length, 0, field);
    });
    select({ kind: "field", key }, sectionKey!, true);
    jumpTo(`q-${key}`, sectionKey!);
  };

  const duplicateQuestion = (si: number, fi: number) => {
    const copy = clone(def.sections[si].fields[fi]);
    copy.key = keyFromLabel(copy.label || copy.key, takenKeys());
    fresh.current.add(copy.key);
    update((d) => d.sections[si].fields.splice(fi + 1, 0, copy));
    select({ kind: "field", key: copy.key }, def.sections[si].key);
  };

  const duplicateSection = (si: number) => {
    const taken = takenKeys();
    const s = clone(def.sections[si]);
    s.key = keyFromLabel(`${s.title} copy`, new Set(def.sections.map((x) => x.key)), "section");
    s.title = `${s.title} (copy)`;
    s.fields = s.fields.map((f) => {
      const key = keyFromLabel(f.label || "question", taken);
      taken.add(key);
      return { ...f, key, show_if: undefined };
    });
    update((d) => d.sections.splice(si + 1, 0, s));
    select({ kind: "section", key: s.key }, s.key);
    toast.success("Section duplicated. Conditions inside it were removed; set them again if needed.");
  };

  const deleteQuestion = (si: number, fi: number) => {
    const f = def.sections[si].fields[fi];
    const n = dependentsOf(def, f.key);
    const empty = !f.label?.trim() && !f.label_am?.trim();
    if (!empty && !window.confirm(`Delete this question?${n ? ` ${n} item${n === 1 ? "" : "s"} shown only for its answers will then always show.` : ""}`)) return;
    update((d) => {
      d.sections[si].fields.splice(fi, 1);
      clearConditionsOn(d, new Set([f.key]));
    });
  };
  const deleteSection = (si: number) => {
    const s = def.sections[si];
    if ((s.fields.length || s.title.trim()) && !window.confirm(`Delete “${s.title}” and its ${s.fields.length} questions?`)) return;
    update((d) => {
      d.sections.splice(si, 1);
      clearConditionsOn(d, new Set(s.fields.map((f) => f.key)));
    });
  };

  const moveField = (si: number, fi: number, dir: -1 | 1) =>
    update((d) => {
      const fields = d.sections[si].fields;
      const [f] = fields.splice(fi, 1);
      fields.splice(fi + dir, 0, f);
    });
  const moveSection = (si: number, dir: -1 | 1) =>
    update((d) => {
      const [s] = d.sections.splice(si, 1);
      d.sections.splice(si + dir, 0, s);
    });

  const statusLabel = { saved: "Saved", saving: "Saving…", unsaved: "Unsaved changes", error: "Not saved: see the problem below" }[saveState];

  return (
    <div className="flex flex-col gap-4">
      {/* ---------- top bar ---------- */}
      <header className="z-20 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm lg:sticky lg:top-[4.5rem]">
        <Button variant="outline" size="icon" onClick={exit} aria-label="Back to the form">
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="min-w-0 flex-1 basis-56">
          <p className="truncate font-bold text-slate-900">{form.name}</p>
          <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
            <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">Draft version {form.draft?.version_number}</span>
            {dirty && problems.length > 0 ? (
              <button type="button" className="font-semibold text-red-700 underline" onClick={() => goTo(problems[0].kind, problems[0].key)}>
                Not saved yet: {problems.length} thing{problems.length === 1 ? "" : "s"} to finish
              </button>
            ) : (
              <span role="status" className={saveState === "error" ? "font-medium text-red-600" : ""}>
                {statusLabel}
              </span>
            )}
            <span>
              · {counts.sections} section{counts.sections === 1 ? "" : "s"} · {counts.questions} question{counts.questions === 1 ? "" : "s"}
            </span>
            {counts.missingAmharic > 0 && <span className="font-medium text-amber-700">· {counts.missingAmharic} without Amharic</span>}
          </div>
        </div>

        <div className="relative w-full sm:w-52">
          <Search className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <label htmlFor="form-search" className="sr-only">
            Search the form
          </label>
          <Input id="form-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search questions…" className="pl-9" />
          {searchResults.length > 0 && (
            <ul className="absolute left-0 right-0 top-full z-30 mt-1 max-h-80 overflow-y-auto rounded-lg border bg-white py-1 shadow-lg">
              {searchResults.map(({ section, field }) => (
                <li key={field.key}>
                  <button
                    type="button"
                    className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50"
                    onClick={() => {
                      setSearch("");
                      goTo("field", field.key);
                    }}
                  >
                    <span className="block truncate text-slate-900">{field.label || field.label_am}</span>
                    <span className="block truncate text-xs text-slate-500">{section.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <Button
          variant="outline"
          className="gap-1 lg:hidden"
          onClick={() => {
            setTab("preview");
            setPanelOpen(true);
          }}
        >
          <Smartphone className="h-4 w-4" /> Preview
        </Button>
        <Button variant="outline" className="gap-1" onClick={undo} disabled={!historySize}>
          <Undo2 className="h-4 w-4" /> Undo
        </Button>
        {canPublish && <Button onClick={review}>Review &amp; publish</Button>}
      </header>

      {serverErrors.length > 0 && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <p className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4" /> Fix these first:
          </p>
          <ul className="mt-1 list-disc pl-6">
            {serverErrors.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[210px_minmax(0,1fr)_330px] xl:grid-cols-[230px_minmax(0,1fr)_370px]">
        {/* ---------- left: question types and sections ---------- */}
        <div className={`${panelClass} ${sidePanelClass} divide-y`}>
          <section aria-labelledby="palette-title" className="p-3">
            <h2 id="palette-title" className="px-2 text-sm font-bold text-primary">
              Add a question
            </h2>
            <p className="px-2 pb-2 text-xs text-slate-500">Click a type to add it to the form.</p>
            {PALETTE.map((g) => (
              <div key={g.group} className="pb-2">
                <p className="px-2 py-1 text-xs font-semibold text-slate-500">{g.group}</p>
                <div className="grid grid-cols-2 gap-0.5 lg:grid-cols-1">
                  {g.items.map(({ type, icon: Icon }) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => addQuestion(type)}
                      className="group flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm text-slate-700 hover:bg-primary/5 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-100 text-primary group-hover:bg-primary group-hover:text-white">
                        <Icon className="h-4 w-4" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1 truncate">{FIELD_TYPE_LABEL[type]}</span>
                      <Plus className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-primary" aria-hidden />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </section>
          <nav aria-label="Sections" className="flex flex-col gap-0.5 p-3">
            <h2 className="px-2 pb-1 text-sm font-bold text-primary">Sections</h2>
            {def.sections.map((s) => (
              <button
                key={s.key}
                type="button"
                aria-current={activeSection === s.key || undefined}
                onClick={() => goTo("section", s.key)}
                className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm ${activeSection === s.key ? "bg-primary/10 font-semibold text-primary" : "text-slate-700 hover:bg-slate-50"}`}
              >
                <span className="truncate">
                  {s.number ? `${s.number}. ` : ""}
                  {s.title || "New section"}
                </span>
                <span className="shrink-0 text-xs font-normal text-slate-500">{s.fields.length}</span>
              </button>
            ))}
            <Button variant="outline" size="sm" className="mt-2 border-dashed" onClick={addSection}>
              <Plus className="h-4 w-4" /> Add section
            </Button>
          </nav>
        </div>

        {/* ---------- middle: the form ---------- */}
        <main className="min-w-0 space-y-4">
          {def.sections.length === 0 && (
            <div className="rounded-xl border-2 border-dashed border-slate-300 bg-white p-10 text-center">
              <MousePointerClick className="mx-auto h-8 w-8 text-slate-400" aria-hidden />
              <p className="mt-2 font-semibold text-slate-900">This form is empty</p>
              <p className="text-sm text-slate-500">Choose a question type to start.</p>
            </div>
          )}
          {def.sections.map((s, si) => {
            const isCollapsed = collapsed.has(s.key);
            const isSelected = selected?.kind === "section" && selected.section.key === s.key;
            const issues = problemsOf("section", s.key);
            return (
              <section
                key={s.key}
                id={`s-${s.key}`}
                className={`scroll-mt-40 rounded-xl border bg-white ${isSelected ? "border-primary ring-2 ring-primary/25" : activeSection === s.key ? "border-primary/40" : "border-slate-200"}`}
              >
                <div className="flex items-start gap-1 px-3 py-3">
                  <button
                    type="button"
                    aria-label={isCollapsed ? "Expand section" : "Collapse section"}
                    aria-expanded={!isCollapsed}
                    onClick={() =>
                      setCollapsed((c) => {
                        const n = new Set(c);
                        if (!n.delete(s.key)) n.add(s.key);
                        return n;
                      })
                    }
                    className="mt-0.5 rounded p-1 text-slate-500 hover:bg-slate-100"
                  >
                    {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </button>
                  <button type="button" aria-pressed={isSelected} onClick={() => select({ kind: "section", key: s.key }, s.key)} className="min-w-0 flex-1 text-left">
                    <span className="block font-bold text-slate-900">
                      {s.number && <span className="mr-1.5 text-golden-deep">{s.number}.</span>}
                      {s.title || <em className="font-normal text-slate-500">New section</em>}
                    </span>
                    {s.title_am && (
                      <span lang="am" className="block text-sm text-slate-600">
                        {s.title_am}
                      </span>
                    )}
                    <Tags condition={s.show_if && conditionText(def, s.show_if)} issues={issues} noAmharic={!s.title_am?.trim()} />
                  </button>
                  <RowActions
                    what="section"
                    isFirst={si === 0}
                    isLast={si === def.sections.length - 1}
                    onDuplicate={() => duplicateSection(si)}
                    onMove={(dir) => moveSection(si, dir)}
                    onDelete={() => deleteSection(si)}
                  />
                </div>

                {!isCollapsed && (
                  <div className="space-y-2 border-t px-3 py-3">
                    {s.fields.map((f, fi) => (
                      <QuestionRow
                        key={f.key}
                        field={f}
                        index={fi + 1}
                        selected={selected?.kind === "field" && selected.field.key === f.key}
                        condition={f.show_if && conditionText(def, f.show_if)}
                        issues={problemsOf("field", f.key)}
                        isFirst={fi === 0}
                        isLast={fi === s.fields.length - 1}
                        onSelect={() => select({ kind: "field", key: f.key }, s.key)}
                        onDuplicate={() => duplicateQuestion(si, fi)}
                        onMove={(dir) => moveField(si, fi, dir)}
                        onDelete={() => deleteQuestion(si, fi)}
                      />
                    ))}
                    {s.fields.length === 0 && (
                      <p className="rounded-lg border-2 border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-500">
                        {activeSection === s.key ? "No questions yet. Choose a question type to add one here." : "No questions yet. Select this section, then choose a question type."}
                      </p>
                    )}
                    <Button variant="ghost" size="sm" className="gap-1 text-slate-600" onClick={() => setPasteInto(s.key)}>
                      <ClipboardPaste className="h-4 w-4" /> Paste many questions
                    </Button>
                  </div>
                )}
              </section>
            );
          })}

          <div className={`${panelClass} space-y-2 p-4`}>
            <Label htmlFor="change-note">What changed in this version (shown in the version history)</Label>
            <textarea
              id="change-note"
              rows={2}
              className={textareaClass}
              value={changeNote}
              onChange={(e) => {
                setChangeNote(e.target.value);
                revision.current += 1;
                setDirty(true);
                setSaveState("unsaved");
              }}
            />
          </div>
        </main>

        {/* ---------- right: settings or preview (small screens: opens over the form) ---------- */}
        <aside
          ref={panel}
          aria-label="Settings and preview"
          className={`${panelClass} ${sidePanelClass} ${panelOpen ? "max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-40 max-lg:max-h-[75dvh] max-lg:overflow-y-auto max-lg:rounded-b-none max-lg:shadow-[0_-8px_30px_rgba(3,30,45,0.25)]" : "max-lg:hidden"}`}
        >
          <div className="sticky top-0 z-10 flex items-center border-b bg-white px-2">
            {(["settings", "preview"] as const).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={tab === t}
                onClick={() => setTab(t)}
                className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-semibold ${tab === t ? "border-primary text-primary" : "border-transparent text-slate-500 hover:text-slate-800"}`}
              >
                {t === "settings" ? "Settings" : "Preview"}
              </button>
            ))}
            <span className="flex-1" />
            <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Close" onClick={() => setPanelOpen(false)}>
              <X className="h-4 w-4" />
            </Button>
          </div>

          {tab === "preview" ? (
            <LivePreview definition={def} />
          ) : !selected ? (
            <div className="px-6 py-14 text-center text-sm text-slate-500">
              <MousePointerClick className="mx-auto mb-2 h-7 w-7 text-slate-400" aria-hidden />
              Click a question or a section to change its settings here.
            </div>
          ) : (
            <div className="space-y-4 p-4">
              <p className="text-xs font-semibold text-slate-500">{selected.kind === "section" ? "Section" : FIELD_TYPE_LABEL[selected.field.type]}</p>
              {selected.kind === "section" ? (
                <SectionSettings
                  key={selected.section.key}
                  section={selected.section}
                  focusTitle={justAdded === selected.section.key}
                  conditionSources={sourcesBefore(selected.si, 0)}
                  onChange={(patch) => update((d) => void Object.assign(d.sections[selected.si], patch), `s:${selected.section.key}:${Object.keys(patch)}`)}
                />
              ) : (
                <FieldSettings
                  key={selected.field.key}
                  field={selected.field}
                  focusText={justAdded === selected.field.key}
                  conditionSources={sourcesBefore(selected.si, selected.fi)}
                  onChange={(patch) => update((d) => void Object.assign(d.sections[selected.si].fields[selected.fi], patch), `q:${selected.field.key}:${Object.keys(patch)}`)}
                />
              )}
            </div>
          )}
        </aside>
      </div>

      {/* ---------- dialogs ---------- */}
      {pasteInto !== null && (
        <PasteDialog
          sectionTitle={def.sections.find((s) => s.key === pasteInto)?.title ?? ""}
          takenKeys={takenKeys()}
          onClose={() => setPasteInto(null)}
          onAdd={(fields) => {
            fields.forEach((f) => fresh.current.add(f.key));
            update((d) => d.sections.find((s) => s.key === pasteInto)?.fields.push(...fields));
            toast.success(`${fields.length} question${fields.length === 1 ? "" : "s"} added.`);
            setPasteInto(null);
          }}
        />
      )}

      {reviewing && (
        <ReviewDialog
          form={form}
          changeNote={changeNote}
          setChangeNote={setChangeNote}
          saveFirst={saveNow}
          onClose={() => setReviewing(false)}
          onDone={() => {
            setDirty(false);
            setReviewing(false);
            onExit();
          }}
        />
      )}
    </div>
  );
}

/* =================== rows in the middle =================== */
/** What is special about a question or section, and what is missing. */
function Tags({ condition, issues, noAmharic, children }: { condition?: string; issues: string[]; noAmharic: boolean; children?: React.ReactNode }) {
  return (
    <span className="mt-1 flex flex-wrap gap-1 text-[11px] empty:hidden">
      {children}
      {condition && (
        <span className="flex max-w-full items-center gap-1 rounded bg-violet-50 px-1.5 py-0.5 text-violet-800">
          <GitBranch className="h-3 w-3 shrink-0" aria-hidden /> <span className="truncate">Only when {condition}</span>
        </span>
      )}
      {issues.map((i) => (
        <span key={i} className="rounded bg-red-100 px-1.5 py-0.5 font-medium text-red-800">
          {i}
        </span>
      ))}
      {noAmharic && <span className="rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-800">Amharic missing</span>}
    </span>
  );
}

function RowActions({ what, isFirst, isLast, onDuplicate, onMove, onDelete }: { what: "question" | "section"; isFirst: boolean; isLast: boolean; onDuplicate: () => void; onMove: (dir: -1 | 1) => void; onDelete: () => void }) {
  const button = (label: string, Icon: LucideIcon, onClick: () => void, disabled = false, tone = "text-slate-500") => (
    <Button variant="ghost" size="icon" className={`h-8 w-7 ${tone}`} title={`${label} ${what}`} aria-label={`${label} ${what}`} disabled={disabled} onClick={onClick}>
      <Icon className="h-3.5 w-3.5" />
    </Button>
  );
  return (
    <div className="flex shrink-0">
      {button("Move up", ArrowUp, () => onMove(-1), isFirst)}
      {button("Move down", ArrowDown, () => onMove(1), isLast)}
      {button("Duplicate", Copy, onDuplicate)}
      {button("Delete", Trash2, onDelete, false, "text-red-500 hover:text-red-600")}
    </div>
  );
}

function QuestionRow({
  field: f,
  index,
  selected,
  condition,
  issues,
  onSelect,
  ...actions
}: {
  field: FormField;
  index: number;
  selected: boolean;
  condition?: string;
  issues: string[];
  isFirst: boolean;
  isLast: boolean;
  onSelect: () => void;
  onDuplicate: () => void;
  onMove: (dir: -1 | 1) => void;
  onDelete: () => void;
}) {
  const Icon = TYPE_ICON[f.type];
  return (
    <div
      id={`q-${f.key}`}
      className={`flex scroll-mt-40 items-start gap-1 rounded-lg border pr-1 ${selected ? "border-primary bg-primary/5 ring-1 ring-primary" : issues.length ? "border-red-300" : "border-slate-200 hover:border-primary/40"}`}
    >
      <button type="button" aria-pressed={selected} onClick={onSelect} className="flex min-w-0 flex-1 items-start gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="text-slate-900">
            <span className="mr-1 text-slate-500">{index}.</span>
            {f.label || f.label_am || <em className="text-slate-500">New question</em>}
            {f.required && (
              <span className="ml-1 text-red-600" title="Answer required">
                *
              </span>
            )}
          </span>
          {f.label && f.label_am && (
            <span lang="am" className="block text-xs text-slate-500">
              {f.label_am}
            </span>
          )}
          <Tags condition={condition} issues={issues} noAmharic={missingAmharic(f)}>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">{FIELD_TYPE_LABEL[f.type]}</span>
            {f.options?.some((o) => o.label || o.label_am) && <span className="max-w-full truncate rounded bg-slate-50 px-1.5 py-0.5 text-slate-500">{f.options.map((o) => o.label || o.label_am || "…").join(" / ")}</span>}
            {f.type === "file" && (
              <span className="rounded bg-slate-50 px-1.5 py-0.5 text-slate-500">
                {(f.accept || ["document"]).map((k) => (k === "document" ? "PDF" : "JPG/PNG")).join(", ")} · {f.max_size_mb ?? 5} MB · {f.max_files ?? 1} file{(f.max_files ?? 1) === 1 ? "" : "s"}
              </span>
            )}
          </Tags>
        </span>
      </button>
      <div className="pt-1">
        <RowActions what="question" {...actions} />
      </div>
    </div>
  );
}

/* =================== paste many questions =================== */
/** One line = one question. "English | አማርኛ" fills both languages. */
const parsePasted = (text: string) =>
  text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(\d+[.)-]|[-•*–])\s*/, "").trim())
    .filter(Boolean)
    .map((line) => {
      const [a, b] = line.split(/\s+\|\s+/);
      if (b) return ETHIOPIC.test(a) && !ETHIOPIC.test(b) ? { label: b.trim(), label_am: a.trim() } : { label: a.trim(), label_am: b.trim() };
      return ETHIOPIC.test(line) ? { label: "", label_am: line } : { label: line, label_am: "" };
    });

function PasteDialog({ sectionTitle, takenKeys, onAdd, onClose }: { sectionTitle: string; takenKeys: Set<string>; onAdd: (f: FormField[]) => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const [type, setType] = useState<"text" | "long_text">("text");
  const [required, setRequired] = useState(true);
  const rows = useMemo(() => parsePasted(text), [text]);

  const add = () => {
    if (!rows.length) return toast.error("Paste at least one line.");
    const taken = new Set(takenKeys);
    const fields = rows.map((r) => {
      const key = keyFromLabel(r.label || "question", taken);
      taken.add(key);
      return { key, type, label: r.label, label_am: r.label_am, required } as FormField;
    });
    onAdd(fields);
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Paste questions into “{sectionTitle}”</DialogTitle>
          <DialogDescription>Each line becomes one question. Numbers at the start are removed. Write “English | አማርኛ” on a line to fill both languages.</DialogDescription>
        </DialogHeader>
        <textarea rows={10} className={textareaClass} value={text} onChange={(e) => setText(e.target.value)} placeholder={"1. Current employer | የአሁኑ አሠሪ\n2. Position | የሥራ መደብ"} />
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <label className="flex items-center gap-2">
            Type
            <select className="h-9 rounded-md border px-2" value={type} onChange={(e) => setType(e.target.value as typeof type)}>
              <option value="text">Short text</option>
              <option value="long_text">Long text</option>
            </select>
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="h-4 w-4 accent-primary" checked={required} onChange={(e) => setRequired(e.target.checked)} />
            Answer required
          </label>
          <span className="ml-auto text-slate-500">
            {rows.length} question{rows.length === 1 ? "" : "s"}
          </span>
        </div>
        {rows.length > 0 && (
          <ol className="max-h-48 list-decimal space-y-1 overflow-y-auto rounded-lg bg-slate-50 py-2 pl-8 pr-3 text-sm">
            {rows.map((r, i) => (
              <li key={i}>
                {r.label || r.label_am}
                {r.label && r.label_am && (
                  <span lang="am" className="block text-xs text-slate-500">
                    {r.label_am}
                  </span>
                )}
                {!r.label_am && <span className="ml-2 text-xs text-amber-700">Amharic missing</span>}
              </li>
            ))}
          </ol>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={add} disabled={!rows.length}>
            Add {rows.length || ""} question{rows.length === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* =================== live preview =================== */
function LivePreview({ definition }: { definition: FormDefinition }) {
  const [language, setLanguage] = useState<Language>("am");
  const [answers, setAnswers] = useState<Answers>({});
  return (
    <div className="space-y-3 bg-slate-50 p-3">
      <label className="flex items-center gap-2 text-xs text-slate-600">
        Language
        <select className="h-8 rounded-md border bg-white px-2 text-sm" value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
          <option value="am">አማርኛ</option>
          <option value="en">English</option>
        </select>
        <span className="ml-auto">Try it: nothing is sent</span>
      </label>
      <FormRenderer definition={definition} answers={answers} onChange={(k, v) => setAnswers((a) => ({ ...a, [k]: v }))} language={language} previewMode />
    </div>
  );
}

/* =================== publish =================== */
function ReviewDialog({
  form,
  changeNote,
  setChangeNote,
  saveFirst,
  onClose,
  onDone,
}: {
  form: FormDetail;
  changeNote: string;
  setChangeNote: (v: string) => void;
  saveFirst: () => Promise<boolean>;
  onClose: () => void;
  onDone: () => void;
}) {
  const [publishDraft, { isLoading: publishing }] = usePublishDraftMutation();
  const [errors, setErrors] = useState<string[]>([]);
  const responses = form.submission_count;

  const confirm = async () => {
    setErrors([]);
    try {
      if (!(await saveFirst())) return;
      await publishDraft({ id: form.form_id, change_note: changeNote.trim() || null }).unwrap();
      toast.success(`Version ${form.draft?.version_number} published. The form page shows it from now on.`);
      onDone();
    } catch (e: any) {
      setErrors(e?.data?.errors || [e?.data?.message || "Something went wrong."]);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Publish version {form.draft?.version_number}?</DialogTitle>
          <DialogDescription>
            The form page will show this version. {responses > 0 && `The ${responses} response${responses === 1 ? "" : "s"} already sent keep the version they were filled with.`}
          </DialogDescription>
        </DialogHeader>
        {errors.length > 0 && (
          <ul className="ml-5 list-disc rounded-lg bg-red-50 py-2 pr-3 text-sm text-red-800">
            {errors.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        )}
        <div className="space-y-1">
          <Label htmlFor="review-note">What changed in this version</Label>
          <textarea id="review-note" rows={2} className={textareaClass} value={changeNote} onChange={(e) => setChangeNote(e.target.value)} />
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>
            Keep editing
          </Button>
          <Button onClick={confirm} disabled={publishing}>
            {publishing ? "Publishing…" : "Publish"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
