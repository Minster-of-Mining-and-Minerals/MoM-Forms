"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChoiceOption, FIELD_TYPE_LABEL, FieldType, FileKind, FormField, MAX_FILES, MAX_FILE_MB, maxFilesOf } from "@/redux/types/form";
import { keyFromLabel } from "./formLogic";
import { textareaClass } from "./FormEditorParts";

interface Props {
  /** The question to edit, or a new one (type chosen in the dialog) */
  field: FormField | null;
  isNew: boolean;
  /** Keys used elsewhere in the form (for new keys) */
  takenKeys: Set<string>;
  /** Earlier choice questions this one can depend on */
  conditionSources: FormField[];
  onSave: (field: FormField) => void;
  onClose: () => void;
}

const NONE = "__none__";

/** Choices editor: English + Amharic label; values are made from the English label and kept once saved. */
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
        <div key={i} className="flex items-center gap-2">
          <Input value={o.label} onChange={(e) => set(i, { label: e.target.value })} placeholder="English" aria-label={`Choice ${i + 1} in English`} />
          <Input lang="am" value={o.label_am ?? ""} onChange={(e) => set(i, { label_am: e.target.value })} placeholder="አማርኛ" aria-label={`Choice ${i + 1} in Amharic`} />
          <Button type="button" variant="ghost" size="icon" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">
            <ArrowUp className="h-4 w-4" />
          </Button>
          <Button type="button" variant="ghost" size="icon" disabled={i === value.length - 1} onClick={() => move(i, 1)} aria-label="Move down">
            <ArrowDown className="h-4 w-4" />
          </Button>
          <Button type="button" variant="ghost" size="icon" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remove choice">
            <Trash2 className="h-4 w-4 text-red-500" />
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" className="gap-1" onClick={() => onChange([...value, { value: "", label: "", label_am: "" }])}>
        <Plus className="h-3.5 w-3.5" /> Add choice
      </Button>
    </div>
  );
}

/** Give every choice a value from its label if it has none yet (values never change once saved). */
const withValues = (items: ChoiceOption[]): ChoiceOption[] => {
  const taken = new Set(items.map((i) => i.value).filter(Boolean));
  return items.map((i) => {
    if (i.value) return i;
    const v = keyFromLabel(i.label || "choice", taken, "choice");
    taken.add(v);
    return { ...i, value: v };
  });
};

/** Sensible starting options for each type. */
export const defaultsFor = (type: FieldType): Partial<FormField> => {
  if (type === "select") return { options: [{ value: "", label: "", label_am: "" }], display: "buttons" };
  if (type === "checkboxes") return { options: [{ value: "", label: "", label_am: "" }] };
  if (type === "file") return { accept: ["document", "image"], max_files: 1, max_size_mb: 5 };
  if (type === "consent") return { text: "", text_am: "", required: true };
  return {};
};

export function FieldEditorDialog({ field, isNew, takenKeys, conditionSources, onSave, onClose }: Props) {
  const [f, setF] = useState<FormField | null>(field);
  useEffect(() => setF(field ? JSON.parse(JSON.stringify(field)) : null), [field]);

  const set = (patch: Partial<FormField>) => setF((cur) => (cur ? { ...cur, ...patch } : cur));
  const source = useMemo(() => conditionSources.find((s) => s.key === f?.show_if?.field), [conditionSources, f?.show_if?.field]);
  const sourceChoices: ChoiceOption[] = source?.options || [];

  if (!f) return null;

  const changeType = (type: FieldType) => {
    // Keep the shared parts; reset type options to sensible defaults
    setF({ key: f.key, type, label: f.label, label_am: f.label_am, help: f.help, help_am: f.help_am, required: f.required, show_if: f.show_if, ...defaultsFor(type) });
  };

  const save = () => {
    if (!(f.label ?? "").trim() && !(f.label_am ?? "").trim()) return toast.error("Write the question (English or Amharic).");
    let out: FormField = { ...f, label: (f.label ?? "").trim(), label_am: f.label_am?.trim() || null, help: f.help?.trim() || null, help_am: f.help_am?.trim() || null };
    if (isNew || !out.key) out.key = keyFromLabel(out.label || "question", takenKeys);
    if (out.options) {
      out.options = withValues(out.options.filter((o) => o.label.trim() || o.label_am?.trim()).map((o) => ({ ...o, label: o.label.trim() || o.label_am!.trim(), label_am: o.label_am?.trim() || null })));
      if (!out.options.length) return toast.error("Add at least one choice.");
    }
    if (out.type === "consent") {
      if (!out.text?.trim() && !out.text_am?.trim()) return toast.error("Write the statement the applicant agrees to.");
      out = { ...out, text: out.text?.trim() || null, text_am: out.text_am?.trim() || null };
    }
    if (out.show_if && (!out.show_if.field || !out.show_if.in.length)) out = { ...out, show_if: undefined };
    if (out.type === "number") {
      if (out.min == null || Number.isNaN(out.min)) delete out.min;
      if (out.max == null || Number.isNaN(out.max)) delete out.max;
      if (out.min != null && out.max != null && out.min > out.max) return toast.error("The minimum is above the maximum.");
    }
    onSave(out);
  };

  return (
    <Dialog open={!!field} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isNew ? "Add question" : "Edit question"}</DialogTitle>
          <DialogDescription>
            {FIELD_TYPE_LABEL[f.type]}
            {!isNew && <span className="ml-2 font-mono text-xs text-slate-400">{f.key}</span>}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {isNew && (
            <div className="space-y-2">
              <Label>Type of answer</Label>
              <Select value={f.type} onValueChange={(v) => changeType(v as FieldType)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(FIELD_TYPE_LABEL) as FieldType[]).map((t) => (
                    <SelectItem key={t} value={t}>
                      {FIELD_TYPE_LABEL[t]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="q-label">Question (English)</Label>
              <textarea id="q-label" autoFocus rows={2} className={textareaClass} value={f.label ?? ""} onChange={(e) => set({ label: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="q-label-am">ጥያቄ (አማርኛ)</Label>
              <textarea id="q-label-am" lang="am" rows={2} className={textareaClass} value={f.label_am ?? ""} onChange={(e) => set({ label_am: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="q-help">Hint (English)</Label>
              <Input id="q-help" value={f.help ?? ""} onChange={(e) => set({ help: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="q-help-am">ማብራሪያ (አማርኛ)</Label>
              <Input id="q-help-am" lang="am" value={f.help_am ?? ""} onChange={(e) => set({ help_am: e.target.value })} />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm">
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
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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

          {/* ---------- condition ---------- */}
          <div className="space-y-2 rounded-lg border p-3">
            <Label>Show this question only when…</Label>
            <Select value={f.show_if?.field ?? NONE} onValueChange={(v) => set({ show_if: v === NONE ? undefined : { field: v, in: [] } })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Always show</SelectItem>
                {conditionSources.map((s) => (
                  <SelectItem key={s.key} value={s.key}>
                    {(s.label || s.label_am || s.key).slice(0, 80)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {source && (
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <span className="text-slate-500">…the answer is:</span>
                {sourceChoices.map((o) => (
                  <label key={o.value} className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-primary"
                      checked={!!f.show_if?.in.includes(o.value)}
                      onChange={(e) =>
                        set({
                          show_if: { field: source.key, in: e.target.checked ? [...(f.show_if?.in || []), o.value] : (f.show_if?.in || []).filter((v) => v !== o.value) },
                        })
                      }
                    />
                    {o.label}
                  </label>
                ))}
              </div>
            )}
            {conditionSources.length === 0 && <p className="text-xs text-slate-500">Add a “one choice” question earlier in the form to use conditions.</p>}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>{isNew ? "Add question" : "Done"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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
