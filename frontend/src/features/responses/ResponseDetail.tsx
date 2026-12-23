"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, ChevronLeft, ChevronRight, Download, FileText, ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { useBreadcrumbTitleEffect } from "@/hooks/useBreadcrumbTitleEffect";
import { useGetSubmissionQuery } from "@/redux/api/submissionApi";
import { FormFilesApi, FormFilesContext, FormRenderer } from "@/features/forms/component/FormRenderer";
import { Language } from "@/features/forms/component/formLogic";
import { formatDateTime } from "@/utils/date";
import { downloadProtected } from "@/utils/authDownload";
import FileViewer from "./FileViewer";

const sizeText = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export default function ResponseDetail() {
  const { submissionId } = useParams<{ submissionId: string }>();
  const router = useRouter();
  const { data: s, isLoading, isError } = useGetSubmissionQuery(submissionId, { skip: !submissionId });
  useBreadcrumbTitleEffect(s?.reference_no, submissionId);
  const [language, setLanguage] = useState<Language>("en");
  const [viewing, setViewing] = useState<string | null>(null);

  const filesApi: FormFilesApi = useMemo(
    () => ({
      files: Object.fromEntries((s?.files ?? []).map((f) => [f.file_id, f])),
      open: setViewing,
    }),
    [s],
  );

  if (isLoading) return <Loading01 />;
  if (isError || !s) return <p className="p-8 text-center text-red-600">Response not found.</p>;

  const back = `/responses?form=${s.form_id}`;
  const go = (id: string | null) => id && router.push(`/responses/${id}`);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start gap-3">
        <Button variant="outline" size="icon" aria-label="Back to responses" asChild>
          <Link href={back}>
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="font-mono text-2xl font-bold text-primary">{s.reference_no}</h1>
          <p className="text-sm text-slate-600">
            {s.form.name} · sent {formatDateTime(s.submitted_at)} · filled in {s.language === "am" ? "Amharic" : "English"} · form version {s.version.version_number}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select aria-label="Show in language" className="h-9 rounded-md border bg-white px-2 text-sm" value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
            <option value="en">English</option>
            <option value="am">አማርኛ</option>
          </select>
          <Button variant="outline" size="icon" aria-label="Newer response" title="Newer" disabled={!s.newer_id} onClick={() => go(s.newer_id)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" aria-label="Older response" title="Older" disabled={!s.older_id} onClick={() => go(s.older_id)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          <FormFilesContext.Provider value={filesApi}>
            <FormRenderer definition={s.version.definition} answers={s.answers} language={language} readOnly />
          </FormFilesContext.Provider>
        </div>
        <aside className="space-y-3">
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="mb-2 font-semibold text-slate-900">Documents ({s.files.length})</h2>
            {s.files.length === 0 ? (
              <p className="text-sm text-slate-500">No files.</p>
            ) : (
              <ul className="space-y-2">
                {s.files.map((f) => (
                  <li key={f.file_id} className="flex items-center gap-2 text-sm">
                    {f.kind === "image" ? <ImageIcon className="h-4 w-4 shrink-0 text-slate-500" /> : <FileText className="h-4 w-4 shrink-0 text-slate-500" />}
                    <button type="button" className="min-w-0 flex-1 truncate text-left text-primary hover:underline" title={f.original_name} onClick={() => filesApi.open?.(f.file_id)}>
                      {f.original_name}
                    </button>
                    <span className="shrink-0 text-xs text-slate-500">{sizeText(f.size_bytes)}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 shrink-0"
                      aria-label={`Download ${f.original_name}`}
                      onClick={() => downloadProtected(`/submissions/files/${f.file_id}?download=1`, f.original_name).catch((e) => toast.error(e?.message || "Could not download."))}
                    >
                      <Download className="h-3.5 w-3.5" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>

      {viewing && <FileViewer submissionId={s.submission_id} fileId={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}
