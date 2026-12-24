"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { useBreadcrumbTitleEffect } from "@/hooks/useBreadcrumbTitleEffect";
import { useGetSubmissionQuery } from "@/redux/api/submissionApi";
import { FormFilesApi, FormFilesContext, FormRenderer } from "@/features/forms/component/FormRenderer";
import { Language } from "@/features/forms/component/formLogic";
import { formatDateTime } from "@/utils/date";
import FileViewer from "./FileViewer";
import ResponseDocuments from "./ResponseDocuments";

export default function ResponseDetail() {
  const { submissionId } = useParams<{ submissionId: string }>();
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
          <select aria-label="Show in language" className="h-10 rounded-md border bg-white px-2 text-sm" value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
            <option value="en">English</option>
            <option value="am">አማርኛ</option>
          </select>
        </div>
      </div>

      {/* Wide screens: the documents stay open beside the answers. Smaller ones: a card for each above them. */}
      <div className={s.files.length ? "grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]" : ""}>
        <div className="min-w-0">
          <FormFilesContext.Provider value={filesApi}>
            <FormRenderer definition={s.version.definition} answers={s.answers} language={language} readOnly />
          </FormFilesContext.Provider>
        </div>
        {s.files.length > 0 && <ResponseDocuments key={s.submission_id} files={s.files} definition={s.version.definition} language={language} onFullScreen={setViewing} />}
      </div>

      <nav aria-label="Move between responses" className="sticky bottom-3 z-20 grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-[0_-2px_16px_rgba(5,43,64,0.16)] sm:gap-4 sm:px-3">
        <Neighbour side="previous" to={s.previous} />
        <p className="whitespace-nowrap text-center text-sm text-slate-600">
          <strong className="text-primary">{s.position}</strong> of {s.total}
          <span className="hidden sm:inline"> responses</span>
        </p>
        <Neighbour side="next" to={s.next} />
      </nav>

      {viewing && <FileViewer submissionId={s.submission_id} fileId={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}

/** The button to the response before or after this one, with that person's name. */
function Neighbour({ side, to }: { side: "previous" | "next"; to: { submission_id: string; name: string } | null }) {
  const next = side === "next";
  const Icon = next ? ChevronRight : ChevronLeft;
  const place = next ? "justify-self-end text-right" : "justify-self-start text-left";
  if (!to) return <p className={`px-3 text-sm text-slate-500 ${place}`}>{next ? "This is the last one" : "This is the newest one"}</p>;
  return (
    <Link
      href={`/responses/${to.submission_id}`}
      title={to.name}
      className={`flex min-h-12 min-w-0 max-w-full items-center gap-2 rounded-lg border px-3 py-1.5 text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${place} ${
        next ? "flex-row-reverse border-golden-bright bg-golden-bright hover:bg-golden-bright/85" : "border-slate-300 bg-white hover:bg-slate-50"
      }`}
    >
      <Icon className="h-5 w-5 shrink-0" aria-hidden />
      <span className="min-w-0 leading-tight">
        <span className="block text-xs">{next ? "Next" : "Previous"}</span>
        <span className="block max-w-[16rem] truncate text-sm font-semibold">{to.name}</span>
      </span>
    </Link>
  );
}
