"use client";

import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Download, FileText, ImageIcon, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FormDefinition, UploadedFile } from "@/redux/types/form";
import { type Language, pickText } from "@/features/forms/component/formLogic";
import { downloadProtected } from "@/utils/authDownload";
import { FileContent } from "./FileViewer";
import { sizeText } from "./responsesLogic";

const download = (f: UploadedFile) => downloadProtected(`/submissions/files/${f.file_id}?download=1`, f.original_name).catch((e) => toast.error(e?.message || "Could not download."));

/** Room for a document beside the answers (Tailwind's xl, as in ResponseDetail) */
const WIDE = "(min-width: 1280px)";
const useWide = () =>
  useSyncExternalStore(
    (changed) => {
      const m = window.matchMedia(WIDE);
      m.addEventListener("change", changed);
      return () => m.removeEventListener("change", changed);
    },
    () => window.matchMedia(WIDE).matches,
    () => false,
  );

/** The files of a response: open on the page on a wide screen, a card each on a phone (nothing is loaded until it is opened). */
export default function ResponseDocuments({ files, definition, language, onFullScreen }: { files: UploadedFile[]; definition: FormDefinition; language: Language; onFullScreen: (fileId: string) => void }) {
  const wide = useWide();
  const [chosen, setChosen] = useState(files[0].file_id);
  const file = files.find((f) => f.file_id === chosen) ?? files[0];

  /** The question a file answers, e.g. "CV" */
  const question = (f: UploadedFile) => {
    const q = definition.sections.flatMap((x) => x.fields).find((x) => x.key === f.field_key);
    return q ? pickText(q.label, q.label_am, language) : "";
  };
  const about = (f: UploadedFile) => [question(f), sizeText(Number(f.size_bytes))].filter(Boolean).join(", ");
  /** Two files of one question are told apart by their file names */
  const tabName = (f: UploadedFile) => (files.filter((x) => x.field_key === f.field_key).length === 1 && question(f)) || f.original_name;

  if (!wide) {
    return (
      <section aria-label="Documents" className="order-first grid min-w-0 gap-3 sm:grid-cols-2">
        {files.map((f) => {
          const Icon = f.kind === "image" ? ImageIcon : FileText;
          return (
            <article key={f.file_id} className="flex min-w-0 flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-primary text-golden-bright">
                  <Icon className="h-6 w-6" aria-hidden />
                </span>
                <div className="min-w-0">
                  <h2 className="line-clamp-2 break-words font-semibold leading-snug text-slate-900">{f.original_name}</h2>
                  <p className="text-sm text-slate-600">{about(f)}</p>
                </div>
              </div>
              <div className="mt-auto grid grid-cols-2 gap-2">
                <Button className="h-11" aria-label={`Open ${f.original_name}`} onClick={() => onFullScreen(f.file_id)}>
                  Open
                </Button>
                <Button variant="outline" className="h-11 gap-2" aria-label={`Download ${f.original_name}`} onClick={() => download(f)}>
                  <Download className="h-4 w-4" aria-hidden /> Download
                </Button>
              </div>
            </article>
          );
        })}
      </section>
    );
  }

  return (
    // Always between the top of the page and the Previous / Next bar, also while the answers scroll
    <section aria-label="Documents" className="sticky top-20 flex h-[calc(100dvh-17rem)] min-h-[380px] min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
      <header className="flex items-center gap-2 px-4 py-2.5">
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold text-primary" title={file.original_name}>
            {file.original_name}
          </h2>
          <p className="truncate text-sm text-slate-600">{about(file)}</p>
        </div>
        <Button variant="outline" size="icon" className="h-10 w-10 shrink-0" aria-label={`Show ${file.original_name} in full screen`} title="Full screen" onClick={() => onFullScreen(file.file_id)}>
          <Maximize2 className="h-4 w-4" />
        </Button>
        <Button variant="outline" size="icon" className="h-10 w-10 shrink-0" aria-label={`Download ${file.original_name}`} title="Download" onClick={() => download(file)}>
          <Download className="h-4 w-4" />
        </Button>
      </header>
      {files.length > 1 && (
        <div role="group" aria-label="Choose a document" className="flex shrink-0 gap-1 overflow-x-auto border-t bg-slate-50 px-3 py-2">
          {files.map((f) => {
            const on = f.file_id === file.file_id;
            return (
              <button
                key={f.file_id}
                type="button"
                aria-pressed={on}
                title={f.original_name}
                onClick={() => setChosen(f.file_id)}
                className={`max-w-48 shrink-0 truncate rounded-md px-3 py-1.5 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${on ? "bg-primary text-white" : "text-primary hover:bg-slate-200"}`}
              >
                {tabName(f)}
              </button>
            );
          })}
        </div>
      )}
      <div className="flex min-h-0 flex-1 items-center justify-center border-t bg-slate-200">
        <FileContent key={file.file_id} file={file} narrow />
      </div>
    </section>
  );
}
