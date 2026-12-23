"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ChoiceOption, FileKind, FormField, MAX_FILES, MAX_FILE_MB, maxFilesOf } from "@/redux/types/form";
import { newChoice } from "./editorLogic";
import { ConditionEditor, textareaClass } from "./FormEditorParts";

/** Choices editor: English and Amharic text. */
function ChoicesEditor({ value, onChange }: { value: ChoiceOption[]; onChange: (v: ChoiceOption[]) => void }) {
  const set = (i: number, patch: Partial<ChoiceOption>) => onChange(value.map((o, j) => (j === i ? { ...o, ...patch } : o)));
  const move = (i: number, d: number) => {
    const next = [...value];
    const [x] = next.splice(i, 1);
    next.splice(i + d, 0, x);
    onChange(next);
  };
  return (
    <div className="space-y-2">
      {value.map((o, i) => (
        <div key={o.value} className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1.5">
          <div className="min-w-0 flex-1 space-y-1">
            <Input className="h-8 bg-white" value={o.label} onChange={(e) => set(i, { label: e.target.value })} placeholder="English" aria-label={`Choice ${i + 1} in English`} />
            <Input className="h-8 bg-white" lang="am" value={o.label_am ?? ""} onChange={(e) => set(i, { label_am: e.target.value })} placeholder="አማርኛ" aria-label={`Choice ${i + 1} in Amharic`} />
          </div>
          <div className="flex shrink-0 flex-col">
            <Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move choice ${i + 1} up`}>
              <ArrowUp className="h-3.5 w-3.5" />
            </Button>
            <Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={i === value.length - 1} onClick={() => move(i, 1)} aria-label={`Move choice ${i + 1} down`}>
              <ArrowDown className="h-3.5 w-3.5" />
            </Button>
          </div>
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label={`Remove choice ${i + 1}`}>
            <Trash2 className="h-3.5 w-3.5 text-red-500" />
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" className="gap-1" onClick={() => onChange([...value, newChoice()])}>
        <Plus className="h-3.5 w-3.5" /> Add choice
      </Button>
    </div>
  );
}

/** Settings of one question, in the builder's right panel. Every change applies at once. */
export function FieldSettings({ field: f, conditionSources, focusText, onChange: set }: {
  field: FormField;
  /** Earlier choice questions this one can depend on */
  conditionSources: FormField[];
  /** A question just added: ready to type its text */
  focusText?: boolean;
  onChange: (patch: Partial<FormField>) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="q-label">Question (English)</Label>
        <textarea id="q-label" autoFocus={focusText} rows={2} className={textareaClass} value={f.label ?? ""} onChange={(e) => set({ label: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="q-label-am">ጥያቄ (አማርኛ)</Label>
        <textarea id="q-label-am" lang="am" rows={2} className={textareaClass} value={f.label_am ?? ""} onChange={(e) => set({ label_am: e.target.value })} />
      </div>
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" className="h-4 w-4 accent-primary" checked={!!f.required} onChange={(e) => set({ required: e.target.checked })} />
        Answer required
      </label>

      {/* ---------- type options ---------- */}
      {(f.type === "text" || f.type === "long_text") && (
        <div className="space-y-1">
          <Label htmlFor="q-maxlen">Longest answer (characters)</Label>
          <Input
            id="q-maxlen"
            type="number"
            min={1}
            max={5000}
            className="w-36"
            value={f.max_length ?? ""}
            placeholder={f.type === "text" ? "300" : "5000"}
            onChange={(e) => set({ max_length: e.target.value === "" ? undefined : Math.min(5000, Math.max(1, Number(e.target.value))) })}
          />
        </div>
      )}

      {f.type === "number" && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-2">
              <Label htmlFor="q-unit">Unit</Label>
              <Input id="q-unit" value={f.unit ?? ""} onChange={(e) => set({ unit: e.target.value })} placeholder="e.g. years" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="q-min">Minimum</Label>
              <Input id="q-min" type="number" value={f.min ?? ""} onChange={(e) => set({ min: e.target.value === "" ? undefined : Number(e.target.value) })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="q-max">Maximum</Label>
              <Input id="q-max" type="number" value={f.max ?? ""} onChange={(e) => set({ max: e.target.value === "" ? undefined : Number(e.target.value) })} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-primary" checked={!!f.integer} onChange={(e) => set({ integer: e.target.checked })} />
            Whole numbers only
          </label>
        </div>
      )}

      {(f.type === "select" || f.type === "checkboxes") && (
        <div className="space-y-2">
          <Label>Choices</Label>
          <ChoicesEditor value={f.options || []} onChange={(options) => set({ options })} />
          {f.type === "select" && (
            <label className="flex items-center gap-2 pt-1 text-sm">
              Show as
              <select className="h-9 rounded-md border px-2 text-sm" value={f.display ?? "buttons"} onChange={(e) => set({ display: e.target.value as FormField["display"] })}>
                <option value="buttons">Buttons (few choices)</option>
                <option value="dropdown">Dropdown list (many choices)</option>
              </select>
            </label>
          )}
        </div>
      )}

      {f.type === "consent" && (
        <div className="grid grid-cols-1 gap-3">
          <div className="space-y-2">
            <Label htmlFor="q-text">Statement the applicant agrees to (English)</Label>
            <textarea id="q-text" rows={3} className={textareaClass} value={f.text ?? ""} onChange={(e) => set({ text: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="q-text-am">የስምምነት ቃል (አማርኛ)</Label>
            <textarea id="q-text-am" lang="am" rows={3} className={textareaClass} value={f.text_am ?? ""} onChange={(e) => set({ text_am: e.target.value })} />
          </div>
        </div>
      )}

      {f.type === "file" && <FileSettings field={f} set={set} />}

      <div className="space-y-1.5">
        <Label htmlFor="q-help">Hint (English)</Label>
        <Input id="q-help" value={f.help ?? ""} onChange={(e) => set({ help: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="q-help-am">ማብራሪያ (አማርኛ)</Label>
        <Input id="q-help-am" lang="am" value={f.help_am ?? ""} onChange={(e) => set({ help_am: e.target.value })} />
      </div>

      <ConditionEditor what="question" value={f.show_if} sources={conditionSources} onChange={(show_if) => set({ show_if })} />
    </div>
  );
}

const FILE_KIND_OPTIONS: { kind: FileKind; label: string; hint: string }[] = [
  { kind: "document", label: "PDF documents", hint: "CV, certificates, letters" },
  { kind: "image", label: "Pictures", hint: "JPG or PNG — a photo of the document" },
];

/** Which kinds of file, how many and how big (per file). */
function FileSettings({ field: f, set }: { field: FormField; set: (patch: Partial<FormField>) => void }) {
  const accept = f.accept?.length ? f.accept : (["document"] as FileKind[]);
  const toggle = (k: FileKind) => {
    const next = accept.includes(k) ? accept.filter((x) => x !== k) : [...accept, k];
    if (next.length) set({ accept: next });
  };
  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium">Accepted files</legend>
        {FILE_KIND_OPTIONS.map((o) => (
          <label key={o.kind} className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-primary" checked={accept.includes(o.kind)} onChange={() => toggle(o.kind)} />
            <span>
              {o.label}
              <span className="block text-xs text-slate-500">{o.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap gap-4">
        <div className="space-y-1">
          <Label htmlFor={`q-max-files-${f.key}`}>Most files</Label>
          <Input
            id={`q-max-files-${f.key}`}
            type="number"
            min={1}
            max={MAX_FILES}
            className="w-28"
            value={maxFilesOf(f)}
            onChange={(e) => set({ max_files: Math.min(MAX_FILES, Math.max(1, Number(e.target.value) || 1)) })}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`q-max-size-${f.key}`}>Max size per file (MB)</Label>
          <Input
            id={`q-max-size-${f.key}`}
            type="number"
            min={1}
            max={MAX_FILE_MB}
            className="w-28"
            value={f.max_size_mb ?? 5}
            onChange={(e) => set({ max_size_mb: Math.min(MAX_FILE_MB, Math.max(1, Number(e.target.value) || 1)) })}
          />
        </div>
      </div>
      <p className="text-xs text-slate-500">Up to {MAX_FILE_MB} MB per file. The real type of each file is checked on the server.</p>
    </div>
  );
}
