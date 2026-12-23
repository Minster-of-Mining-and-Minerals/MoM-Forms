"use client";

import { createContext, useContext, useRef, useState } from "react";
import { Check, FileText, ImageIcon, Loader2, Paperclip, Trash2, Upload } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { FormDefinition, FormField, FormSection, UploadedFile } from "@/redux/types/form";
import { maxFilesOf } from "@/redux/types/form";
import { Answers, Language, pickText, visibleStructure } from "./formLogic";

/**
 * Shows a form's questions, phone first: one column, large touch targets, Amharic or English.
 * Used by the public form page, the editor's live preview and the admin's view of a response.
 * Files go through FormFilesContext (the public page uploads; the admin view only links to them).
 */

export interface FormFilesApi {
  /** Files already uploaded (by id) */
  files: Record<string, UploadedFile>;
  /** Upload one file to a question; resolves with the saved file */
  upload?: (field: FormField, file: File, onProgress: (pct: number) => void) => Promise<UploadedFile>;
  remove?: (fileId: string) => Promise<void>;
  /** Open a file (admin view: fetched with the sign-in, then shown) */
  open?: (fileId: string) => void;
}
export const FormFilesContext = createContext<FormFilesApi>({ files: {} });

interface Props {
  definition: FormDefinition;
  answers: Answers;
  onChange?: (key: string, value: any) => void;
  language: Language;
  problems?: Record<string, string>;
  readOnly?: boolean;
  /** Editor preview: smaller, nothing is sent */
  previewMode?: boolean;
}

export const textareaClass =
  "w-full rounded-lg border border-input bg-white px-3 py-2.5 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:text-sm";
const inputClass = "h-12 bg-white text-base sm:text-sm";

/**
 * Questions with their follow-ups: a question shown because of the one before it (e.g. "Other" → a text box)
 * belongs to that question, so it gets no number of its own.
 */
const withFollowUps = (fields: FormField[]) => {
  const groups: FormField[][] = [];
  for (const f of fields) {
    const last = groups[groups.length - 1];
    if (last && f.show_if?.field === last[0].key) last.push(f);
    else groups.push([f]);
  }
  return groups;
};

export function FormRenderer({ definition, answers, onChange, language, problems = {}, readOnly, previewMode }: Props) {
  const structure = visibleStructure(definition, answers);
  let n = 0;
  return (
    // Not disabled when read-only: the answers show as text, and file names stay clickable
    <fieldset className="m-0 min-w-0 space-y-5 border-0 p-0">
      {structure.map(({ section, fields }) => (
        <section key={section.key} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <SectionHeader section={section} language={language} />
          <div className="divide-y divide-slate-100">
            {withFollowUps(fields).map((group) => {
              n += 1;
              return (
                <div key={group[0].key}>
                  {group.map((f, i) => (
                    <Question
                      key={f.key}
                      field={f}
                      index={i === 0 ? n : null}
                      value={answers[f.key]}
                      onChange={(v) => onChange?.(f.key, v)}
                      language={language}
                      problem={problems[f.key]}
                      readOnly={readOnly}
                      previewMode={previewMode}
                    />
                  ))}
                </div>
              );
            })}
          </div>
        </section>
      ))}
      {structure.length === 0 && <p className="py-10 text-center text-sm text-slate-500">{language === "am" ? "ጥያቄ የለም።" : "No questions yet."}</p>}
    </fieldset>
  );
}

function SectionHeader({ section, language }: { section: FormSection; language: Language }) {
  const description = pickText(section.description, section.description_am, language);
  return (
    <header className="border-b bg-slate-50 px-4 py-3">
      <h2 lang={language} className="font-semibold text-primary">
        {section.number && <span className="mr-2 text-golden-deep">{section.number}.</span>}
        {pickText(section.title, section.title_am, language)}
      </h2>
      {description && <p className="mt-1 whitespace-pre-line text-xs text-slate-600">{description}</p>}
    </header>
  );
}

function Question({
  field: f,
  index,
  value,
  onChange,
  language,
  problem,
  readOnly,
  previewMode,
}: {
  field: FormField;
  /** null: a follow-up of the question above */
  index: number | null;
  value: any;
  onChange: (v: any) => void;
  language: Language;
  problem?: string;
  readOnly?: boolean;
  previewMode?: boolean;
}) {
  const am = language === "am";
  const id = `answer-${f.key}`;
  const label = pickText(f.label, f.label_am, language);
  const help = pickText(f.help, f.help_am, language);
  const describedBy = [help && `${id}-help`, problem && `${id}-problem`].filter(Boolean).join(" ") || undefined;

  return (
    <div id={id} className={`scroll-mt-24 space-y-2.5 px-4 ${index === null ? "pb-4 pt-1" : "py-4"} ${problem ? "bg-red-50/60" : ""}`}>
      {f.type !== "consent" && (
        <label htmlFor={`${id}-input`} className={`flex gap-2 text-[15px] font-medium text-slate-900 ${index === null ? "sm:pl-6" : ""}`}>
          {index !== null && <span className="shrink-0 text-slate-400">{index}.</span>}
          <span lang={language} className="min-w-0">
            {label}
            {f.required && <span className="ml-1 text-red-500" aria-label={am ? "ግዴታ" : "required"}>*</span>}
          </span>
        </label>
      )}
      {help && f.type !== "consent" && (
        <p id={`${id}-help`} className="-mt-1 pl-6 text-sm text-slate-500">
          {help}
        </p>
      )}
      <div className={f.type === "consent" ? "" : "pl-0 sm:pl-6"}>
        <Answer field={f} id={`${id}-input`} value={value} onChange={onChange} language={language} describedBy={describedBy} invalid={!!problem} readOnly={readOnly} previewMode={previewMode} label={label} />
      </div>
      {problem && (
        <p id={`${id}-problem`} role="alert" className="text-sm font-medium text-red-600 sm:pl-6">
          {problem}
        </p>
      )}
    </div>
  );
}

function Answer({
  field: f,
  id,
  value,
  onChange,
  language,
  describedBy,
  invalid,
  readOnly,
  previewMode,
  label,
}: {
  field: FormField;
  id: string;
  value: any;
  onChange: (v: any) => void;
  language: Language;
  describedBy?: string;
  invalid: boolean;
  readOnly?: boolean;
  previewMode?: boolean;
  label: string;
}) {
  const am = language === "am";
  const common = { id, "aria-describedby": describedBy, "aria-invalid": invalid || undefined };

  // Admin view: answers as text
  if (readOnly && f.type !== "file") {
    const shown = shownValue(f, value, language);
    return shown ? (
      <div className="flex items-start gap-2 rounded-lg border border-[#C9DDF0] bg-[#EAF2FA] px-3 py-2.5 text-[15px] font-medium text-[#0B2C45]">
        <span className="min-w-0 flex-1 whitespace-pre-line break-words">{shown}</span>
        <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-700" aria-hidden />
      </div>
    ) : (
      <p className="text-sm text-slate-400">{am ? "አልተመለሰም" : "Not answered"}</p>
    );
  }

  switch (f.type) {
    case "text":
      return <Input {...common} className={inputClass} value={value ?? ""} maxLength={f.max_length || 300} onChange={(e) => onChange(e.target.value)} />;
    case "long_text":
      return <textarea {...common} rows={4} className={textareaClass} value={value ?? ""} maxLength={f.max_length || 5000} onChange={(e) => onChange(e.target.value)} />;
    case "email":
      return <Input {...common} type="email" inputMode="email" autoComplete="email" className={inputClass} value={value ?? ""} onChange={(e) => onChange(e.target.value)} placeholder="name@example.com" />;
    case "phone":
      return (
        <Input {...common} type="tel" inputMode="tel" autoComplete="tel" className={inputClass} value={value ?? ""} onChange={(e) => onChange(e.target.value)} placeholder="09XX XXX XXX" />
      );
    case "date":
      return <Input {...common} type="date" className={inputClass} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />;
    case "number":
      return (
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Input
              {...common}
              type="number"
              inputMode={f.integer ? "numeric" : "decimal"}
              className={inputClass}
              value={value ?? ""}
              min={f.min}
              max={f.max}
              {...({ step: f.integer ? 1 : "any" } as Record<string, unknown>)}
              onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
            />
          </div>
          {f.unit && <span className="text-sm text-slate-500">{f.unit}</span>}
        </div>
      );
    case "select":
      if (f.display === "dropdown") {
        return (
          <select {...common} className={`${inputClass} w-full rounded-lg border border-input px-3`} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
            <option value="">{am ? "ይምረጡ…" : "Choose…"}</option>
            {(f.options || []).map((o) => (
              <option key={o.value} value={o.value}>
                {pickText(o.label, o.label_am, language)}
              </option>
            ))}
          </select>
        );
      }
      return (
        <div role="radiogroup" aria-label={label} aria-describedby={describedBy} className="grid gap-2 sm:grid-cols-2">
          {(f.options || []).map((o) => {
            const on = value === o.value;
            return (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onChange(on && !f.required ? null : o.value)}
                className={`flex min-h-12 items-center gap-3 rounded-lg border-[1.5px] px-4 py-2.5 text-left text-[15px] transition-colors ${
                  on ? "border-primary bg-primary/10 font-semibold text-primary" : "border-slate-200 bg-white text-slate-700 hover:border-primary"
                }`}
              >
                <span aria-hidden className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-primary" : "border-slate-300"}`}>
                  {on && <span className="h-2.5 w-2.5 rounded-full bg-primary" />}
                </span>
                {pickText(o.label, o.label_am, language)}
              </button>
            );
          })}
        </div>
      );
    case "checkboxes": {
      const list: string[] = Array.isArray(value) ? value : [];
      return (
        <div role="group" aria-label={label} aria-describedby={describedBy} className="grid gap-2 sm:grid-cols-2">
          {(f.options || []).map((o) => (
            <label key={o.value} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-[15px]">
              <input
                type="checkbox"
                className="h-5 w-5 accent-primary"
                checked={list.includes(o.value)}
                onChange={(e) => onChange(e.target.checked ? [...list, o.value] : list.filter((v) => v !== o.value))}
              />
              {pickText(o.label, o.label_am, language)}
            </label>
          ))}
        </div>
      );
    }
    case "consent":
      return (
        <label htmlFor={id} className={`flex cursor-pointer items-start gap-3 rounded-lg border-[1.5px] px-4 py-3 ${value === true ? "border-primary bg-primary/5" : "border-slate-200 bg-white"}`}>
          <input {...common} type="checkbox" className="mt-0.5 h-6 w-6 shrink-0 accent-primary" checked={value === true} onChange={(e) => onChange(e.target.checked ? true : null)} />
          <span lang={language} className="text-[15px] leading-relaxed text-slate-800">
            {label && <span className="mb-1 block font-semibold text-slate-900">{label}{f.required && <span className="ml-1 text-red-500">*</span>}</span>}
            {pickText(f.text, f.text_am, language)}
          </span>
        </label>
      );
    case "file":
      return <FileAnswer field={f} value={value} onChange={onChange} language={language} readOnly={readOnly} previewMode={previewMode} describedBy={describedBy} inputId={id} />;
    default:
      return null;
  }
}

/** An answer as text (admin view). */
export const shownValue = (f: FormField, v: any, language: Language): string => {
  if (v == null || v === "") return "";
  const label = (x: string) => {
    const o = (f.options || []).find((op) => op.value === x);
    return o ? pickText(o.label, o.label_am, language) : x;
  };
  if (f.type === "select") return label(String(v));
  if (f.type === "checkboxes") return [].concat(v).map(label).join(", ");
  if (f.type === "consent") return v === true ? (language === "am" ? "ተስማምቻለሁ" : "Agreed") : "";
  if (f.type === "phone") return String(v).replace(/^\+251/, "0");
  if (f.type === "number") return `${v}${f.unit ? ` ${f.unit}` : ""}`;
  return String(v);
};

const sizeText = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

function FileAnswer({
  field: f,
  value,
  onChange,
  language,
  readOnly,
  previewMode,
  describedBy,
  inputId,
}: {
  field: FormField;
  value: any;
  onChange: (v: any) => void;
  language: Language;
  readOnly?: boolean;
  previewMode?: boolean;
  describedBy?: string;
  inputId: string;
}) {
  const am = language === "am";
  const api = useContext(FormFilesContext);
  const ids: string[] = Array.isArray(value) ? value : [];
  const [busy, setBusy] = useState<{ name: string; pct: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const accept = f.accept?.length ? f.accept : ["document"];
  const acceptAttr = [accept.includes("document") && "application/pdf,.pdf", accept.includes("image") && "image/jpeg,image/png,.jpg,.jpeg,.png"].filter(Boolean).join(",");
  const typesText = [accept.includes("document") && "PDF", accept.includes("image") && "JPG, PNG"].filter(Boolean).join(", ");
  const maxMb = f.max_size_mb || 5;
  const max = maxFilesOf(f);
  const full = ids.length >= max;

  const pick = async (file: File | undefined) => {
    setError(null);
    if (!file) return;
    if (file.size > maxMb * 1024 * 1024) return setError(am ? `ፋይሉ በጣም ትልቅ ነው። ከ${maxMb} MB መብለጥ የለበትም።` : `The file is too large. The limit is ${maxMb} MB.`);
    if (previewMode || !api.upload) return setError(am ? "በቅድመ እይታ ፋይል አይላክም።" : "Files are not uploaded in the preview.");
    setBusy({ name: file.name, pct: 0 });
    try {
      const saved = await api.upload(f, file, (pct) => setBusy({ name: file.name, pct }));
      onChange([...ids, saved.file_id]);
    } catch (e: any) {
      setError(e?.message || (am ? "ፋይሉ አልተላከም። እንደገና ይሞክሩ።" : "The file was not uploaded. Try again."));
    } finally {
      setBusy(null);
      if (input.current) input.current.value = "";
    }
  };

  const remove = async (fileId: string) => {
    setError(null);
    try {
      await api.remove?.(fileId);
    } catch {
      /* already gone */
    }
    onChange(ids.filter((x) => x !== fileId));
  };

  return (
    <div className="space-y-2">
      {ids.length > 0 && (
        <ul className="space-y-2">
          {ids.map((fid) => {
            const file = api.files[fid];
            const Icon = file?.kind === "image" ? ImageIcon : FileText;
            return (
              <li key={fid} className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5">
                <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden />
                <span className="min-w-0 flex-1">
                  {api.open ? (
                    <button type="button" onClick={() => api.open!(fid)} className="block max-w-full truncate text-left text-sm font-medium text-primary hover:underline">
                      {file?.original_name || (am ? "ፋይል" : "File")}
                    </button>
                  ) : (
                    <span className="block truncate text-sm font-medium text-slate-800">{file?.original_name || (am ? "ፋይል" : "File")}</span>
                  )}
                  {file && <span className="text-xs text-slate-500">{sizeText(file.size_bytes)}</span>}
                </span>
                {!readOnly && (
                  <button type="button" onClick={() => remove(fid)} className="flex h-10 w-10 items-center justify-center rounded-lg text-red-600 hover:bg-red-50" aria-label={am ? "ፋይሉን አስወግድ" : `Remove ${file?.original_name || "file"}`}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {readOnly && ids.length === 0 && <p className="text-sm text-slate-400">{am ? "ፋይል የለም" : "No file"}</p>}

      {!readOnly && !full && (
        <>
          <input ref={input} id={inputId} type="file" accept={acceptAttr} className="sr-only" aria-describedby={describedBy} onChange={(e) => pick(e.target.files?.[0])} disabled={!!busy} />
          <label
            htmlFor={inputId}
            className={`flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-3 text-[15px] font-semibold ${
              busy ? "border-slate-200 text-slate-400" : "border-primary/40 text-primary hover:bg-primary/5"
            }`}
          >
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : ids.length ? <Paperclip className="h-5 w-5" /> : <Upload className="h-5 w-5" />}
            {busy ? `${am ? "በመላክ ላይ" : "Uploading"}… ${busy.pct}%` : ids.length ? (am ? "ሌላ ፋይል ያክሉ" : "Add another file") : am ? "ፋይል ይምረጡ" : "Choose a file"}
          </label>
        </>
      )}
      {!readOnly && (
        <p className="text-xs text-slate-500">
          {typesText} · {am ? `እስከ ${maxMb} MB` : `up to ${maxMb} MB`}
          {max > 1 && ` · ${am ? `ቢበዛ ${max} ፋይል` : `up to ${max} files`}`}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
