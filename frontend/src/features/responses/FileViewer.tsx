"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useGetSubmissionQuery } from "@/redux/api/submissionApi";
import type { UploadedFile } from "@/redux/types/form";
import { downloadProtected, fetchProtected } from "@/utils/authDownload";
import PdfPages, { needsPdfPages } from "./PdfPages";

const TYPES = ["application/pdf", "image/jpeg", "image/png"];

/** One document, read with the sign-in token and shown on the page. `narrow`: without the PDF reader's side list, pages as wide as the box. */
export function FileContent({ file, narrow }: { file: UploadedFile; narrow?: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [pdf, setPdf] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canShow = TYPES.includes(file.mime_type);

  useEffect(() => {
    if (!canShow) return;
    let made: string | null = null;
    let closed = false;
    fetchProtected(`/submissions/files/${file.file_id}`)
      .then(({ blob }) => {
        if (closed) return;
        if (file.mime_type === "application/pdf" && needsPdfPages()) return setPdf(blob);
        made = URL.createObjectURL(new Blob([blob], { type: file.mime_type }));
        setUrl(made);
      })
      .catch((e) => !closed && setError(e?.message || "Could not open the file."));
    return () => {
      closed = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [file.file_id, file.mime_type, canShow]);

  if (!canShow) return <p className="text-sm text-slate-600">This file can&apos;t be shown here. Download it to open it.</p>;
  if (error) return <p role="alert" className="text-sm font-medium text-red-600">{error}</p>;
  if (pdf) return <PdfPages blob={pdf} name={file.original_name} />;
  if (!url) return <Loader2 className="h-6 w-6 animate-spin text-slate-400" aria-label="Loading" />;
  if (file.mime_type === "application/pdf") return <iframe src={narrow ? `${url}#navpanes=0&view=FitH` : url} title={file.original_name} className="h-full w-full border-0 bg-white" />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={file.original_name} className="max-h-full max-w-full object-contain" />;
}

/** The documents of a response in a dialog over the page. Starts at `fileId`, or at the first one. */
export default function FileViewer({ submissionId, fileId, onClose }: { submissionId: string; fileId?: string; onClose: () => void }) {
  const { data: s, isError } = useGetSubmissionQuery(submissionId);
  const [chosen, setChosen] = useState(fileId);
  const files = s?.files ?? [];
  const file = files.find((f) => f.file_id === chosen) ?? files[0];

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex h-dvh max-h-dvh max-w-none flex-col gap-0 overflow-hidden rounded-none border-0 p-0 sm:h-[92vh] sm:max-w-[min(64rem,calc(100%-2rem))] sm:rounded-lg sm:border">
        <header className="flex items-center gap-3 border-b py-3 pl-4 pr-12">
          <div className="min-w-0 flex-1">
            <DialogTitle className="truncate text-base text-primary">{file?.original_name ?? "Document"}</DialogTitle>
            <DialogDescription className="font-mono text-xs">{s?.reference_no ?? " "}</DialogDescription>
          </div>
          {file && (
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 gap-1.5"
              onClick={() => downloadProtected(`/submissions/files/${file.file_id}?download=1`, file.original_name).catch((e) => toast.error(e?.message || "Could not download."))}
            >
              <Download className="h-3.5 w-3.5" /> Download
            </Button>
          )}
        </header>
        {files.length > 1 && (
          <div className="flex gap-1 overflow-x-auto border-b bg-slate-50 px-3 py-2">
            {files.map((f) => (
              <button
                key={f.file_id}
                type="button"
                aria-pressed={f.file_id === file?.file_id}
                onClick={() => setChosen(f.file_id)}
                className={`max-w-56 shrink-0 truncate rounded-md px-3 py-1.5 text-sm font-medium ${f.file_id === file?.file_id ? "bg-primary text-white" : "text-slate-700 hover:bg-slate-200"}`}
              >
                {f.original_name}
              </button>
            ))}
          </div>
        )}
        <div className="flex min-h-0 flex-1 items-center justify-center bg-slate-100">
          {file ? (
            <FileContent key={file.file_id} file={file} />
          ) : isError ? (
            <p role="alert" className="text-sm font-medium text-red-600">Could not load the documents.</p>
          ) : s ? (
            <p className="text-sm text-slate-600">No files.</p>
          ) : (
            <Loader2 className="h-6 w-6 animate-spin text-slate-400" aria-label="Loading" />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
