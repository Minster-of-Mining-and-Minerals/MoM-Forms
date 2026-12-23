"use client";

/** Pieces shared by the form builder: section settings and the "show only when" rule. */
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FormField, FormSection, ShowIf } from "@/redux/types/form";

export const textareaClass =
  "w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

/** Show a question or section only for some answers of an earlier choice question. */
export function ConditionEditor({ what, value, sources, onChange }: { what: "question" | "section"; value?: ShowIf; sources: FormField[]; onChange: (v: ShowIf | undefined) => void }) {
  const source = sources.find((f) => f.key === value?.field);
  const choices = source?.options ?? [];
  const toggle = (v: string, on: boolean) =>
    // Only choices that still exist are kept
    onChange({ field: source!.key, in: choices.map((o) => o.value).filter((x) => (x === v ? on : value?.in.includes(x))) });
  return (
    <div className="space-y-2 rounded-lg border p-3">
      <Label htmlFor={`${what}-condition`}>Show this {what} only when…</Label>
      <select
        id={`${what}-condition`}
        className="h-9 w-full rounded-md border bg-white px-2 text-sm"
        value={value?.field ?? ""}
        onChange={(e) => onChange(e.target.value ? { field: e.target.value, in: [] } : undefined)}
      >
        <option value="">Always show</option>
        {value && !source && <option value={value.field}>(question no longer above)</option>}
        {sources.map((f) => (
          <option key={f.key} value={f.key}>
            {(f.label || f.label_am || f.key).slice(0, 90)}
          </option>
        ))}
      </select>
      {source && (
        <div className="space-y-1 text-sm">
          <span className="text-slate-500">…the answer is:</span>
          {choices.map((o) => (
            <label key={o.value} className="flex items-center gap-1.5">
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={!!value?.in.includes(o.value)} onChange={(e) => toggle(o.value, e.target.checked)} />
              {o.label || o.label_am || "(empty choice)"}
            </label>
          ))}
        </div>
      )}
      {sources.length === 0 && !value && <p className="text-xs text-slate-500">Add a “One choice” question earlier in the form to use this.</p>}
    </div>
  );
}

/** Settings of a section, in the builder's right panel. */
export function SectionSettings({ section: s, conditionSources, focusTitle, onChange: set }: { section: FormSection; conditionSources: FormField[]; focusTitle?: boolean; onChange: (patch: Partial<FormSection>) => void }) {
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="s-title">Title (English) *</Label>
        <Input id="s-title" autoFocus={focusTitle} value={s.title} onChange={(e) => set({ title: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="s-title-am">ርዕስ (አማርኛ)</Label>
        <Input id="s-title-am" lang="am" value={s.title_am ?? ""} onChange={(e) => set({ title_am: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="s-num">Number</Label>
        <Input id="s-num" className="w-24" value={s.number ?? ""} onChange={(e) => set({ number: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="s-desc">Instructions (English)</Label>
        <textarea id="s-desc" rows={3} className={textareaClass} value={s.description ?? ""} onChange={(e) => set({ description: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="s-desc-am">መመሪያ (አማርኛ)</Label>
        <textarea id="s-desc-am" lang="am" rows={3} className={textareaClass} value={s.description_am ?? ""} onChange={(e) => set({ description_am: e.target.value })} />
      </div>
      <ConditionEditor what="section" value={s.show_if} sources={conditionSources} onChange={(show_if) => set({ show_if })} />
    </div>
  );
}
