"use client";

/** Pieces shared by the form editor: the section dialog. */
import { useState } from "react";
import { toast } from "sonner";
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
import type { FormField, FormSection } from "@/redux/types/form";

export const textareaClass =
  "w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

/* =================== Section dialog =================== */
export function SectionDialog({
  section,
  isNew,
  conditionSources,
  onSave,
  onClose,
}: {
  section: FormSection;
  isNew: boolean;
  conditionSources: FormField[];
  onSave: (s: FormSection) => void;
  onClose: () => void;
}) {
  const [s, setS] = useState<FormSection>(section);
  const set = (patch: Partial<FormSection>) => setS((cur) => ({ ...cur, ...patch }));
  const source = conditionSources.find((f) => f.key === s.show_if?.field);
  const choices = source?.options || [];

  const save = () => {
    if (s.title.trim().length < 2) return toast.error("Give the section a title.");
    const out: FormSection = {
      ...s,
      title: s.title.trim(),
      title_am: s.title_am?.trim() || null,
      number: s.number?.trim() || null,
      description: s.description?.trim() || null,
      description_am: s.description_am?.trim() || null,
    };
    if (!out.show_if?.field || !out.show_if.in.length) delete out.show_if;
    onSave(out);
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isNew ? "Add section" : "Edit section"}</DialogTitle>
          <DialogDescription>A group of questions, e.g. “Personal information”.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[6rem_1fr]">
          <div className="space-y-2">
            <Label htmlFor="s-num">Number</Label>
            <Input id="s-num" value={s.number ?? ""} onChange={(e) => set({ number: e.target.value })} placeholder="5" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="s-title">Title (English) *</Label>
            <Input id="s-title" value={s.title} onChange={(e) => set({ title: e.target.value })} />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="s-title-am">ርዕስ (አማርኛ)</Label>
            <Input id="s-title-am" lang="am" value={s.title_am ?? ""} onChange={(e) => set({ title_am: e.target.value })} />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="s-desc">Instructions (English)</Label>
            <textarea id="s-desc" rows={3} className={textareaClass} value={s.description ?? ""} onChange={(e) => set({ description: e.target.value })} />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="s-desc-am">መመሪያ (አማርኛ)</Label>
            <textarea id="s-desc-am" lang="am" rows={3} className={textareaClass} value={s.description_am ?? ""} onChange={(e) => set({ description_am: e.target.value })} />
          </div>
        </div>

        <div className="space-y-2 rounded-lg border p-3">
          <Label>Show this section only when…</Label>
          <select
            className="h-9 w-full rounded-md border px-2 text-sm"
            value={s.show_if?.field ?? ""}
            onChange={(e) => set({ show_if: e.target.value ? { field: e.target.value, in: [] } : undefined })}
          >
            <option value="">Always show</option>
            {conditionSources.map((f) => (
              <option key={f.key} value={f.key}>
                {(f.label || f.label_am || f.key).slice(0, 90)}
              </option>
            ))}
          </select>
          {source && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <span className="text-slate-500">…the answer is:</span>
              {choices.map((o) => (
                <label key={o.value} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-primary"
                    checked={!!s.show_if?.in.includes(o.value)}
                    onChange={(e) =>
                      set({
                        show_if: {
                          field: source.key,
                          in: e.target.checked ? [...(s.show_if?.in || []), o.value] : (s.show_if?.in || []).filter((v) => v !== o.value),
                        },
                      })
                    }
                  />
                  {o.label}
                </label>
              ))}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>{isNew ? "Add section" : "Done"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
