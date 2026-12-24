"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, ZoomIn, ZoomOut } from "lucide-react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";

const ZOOMS = [1, 1.5, 2, 3];
/** Phones refuse very large canvases */
const MAX_PIXELS = 10_000_000;

/** Phones and tablets: Chrome on Android has no PDF reader inside a page, and an iPhone shows only the first page. */
export const needsPdfPages = () => navigator.pdfViewerEnabled === false || window.matchMedia("(pointer: coarse)").matches;

/** Draws the pages of a PDF itself (PDF.js), as wide as the box, one under the other. Only the pages near the screen are kept. */
export default function PdfPages({ blob, name }: { blob: Blob; name: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [failed, setFailed] = useState(false);
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(0);

  useEffect(() => {
    let closed = false;
    let stop: (() => void) | undefined;
    (async () => {
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
      const data = new Uint8Array(await blob.arrayBuffer());
      if (closed) return;
      const task = pdfjs.getDocument({ data, isEvalSupported: false });
      stop = () => void task.destroy();
      const opened = await task.promise;
      if (!closed) setDoc(opened);
    })().catch(() => !closed && setFailed(true));
    return () => {
      closed = true;
      stop?.();
    };
  }, [blob]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const o = new ResizeObserver(() => setWidth(el.clientWidth));
    o.observe(el);
    return () => o.disconnect();
  }, []);

  const zoomButton = (label: string, Icon: typeof ZoomIn, to: number) => (
    <button
      type="button"
      aria-label={label}
      disabled={!ZOOMS[to]}
      onClick={() => setZoom(to)}
      className="flex h-11 w-11 items-center justify-center rounded-full text-white hover:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-golden-bright disabled:opacity-40"
    >
      <Icon className="h-5 w-5" aria-hidden />
    </button>
  );

  return (
    <div className="relative h-full w-full min-w-0">
      <div ref={box} role="document" aria-label={name} tabIndex={0} className="h-full w-full overflow-auto focus:outline-none">
        {failed ? (
          <p role="alert" className="p-6 text-center text-sm text-slate-700">
            This document can&apos;t be shown here. Download it to open it.
          </p>
        ) : !doc || !width ? (
          <Loader2 className="mx-auto mt-16 h-6 w-6 animate-spin text-slate-500" aria-label="Loading" />
        ) : (
          <div className="flex w-fit min-w-full flex-col items-center gap-2 px-2 pb-20 pt-2">
            {Array.from({ length: doc.numPages }, (_, i) => (
              <Page key={i} doc={doc} number={i + 1} width={(width - 16) * ZOOMS[zoom]} root={box} />
            ))}
          </div>
        )}
      </div>
      {doc && !failed && (
        <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center rounded-full bg-primary px-1 text-sm font-semibold text-white shadow-lg">
          {zoomButton("Smaller", ZoomOut, zoom - 1)}
          <span className="whitespace-nowrap px-1 tabular-nums" aria-live="polite">
            {doc.numPages} {doc.numPages === 1 ? "page" : "pages"}, {ZOOMS[zoom] * 100}%
          </span>
          {zoomButton("Larger", ZoomIn, zoom + 1)}
        </div>
      )}
    </div>
  );
}

function Page({ doc, number, width, root }: { doc: PDFDocumentProxy; number: number; width: number; root: React.RefObject<HTMLDivElement | null> }) {
  const place = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);
  // A4 until the page is read
  const [ratio, setRatio] = useState(1.414);

  useEffect(() => {
    const o = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { root: root.current, rootMargin: "100% 0px" });
    if (place.current) o.observe(place.current);
    return () => o.disconnect();
  }, [root]);

  useEffect(() => {
    if (!near) return;
    let closed = false;
    let task: RenderTask | undefined;
    (async () => {
      const page = await doc.getPage(number);
      const natural = page.getViewport({ scale: 1 });
      if (closed || !canvas.current) return;
      setRatio(natural.height / natural.width);
      const height = (width * natural.height) / natural.width;
      const sharp = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / (width * height)));
      const viewport = page.getViewport({ scale: (width * sharp) / natural.width });
      canvas.current.width = Math.floor(viewport.width);
      canvas.current.height = Math.floor(viewport.height);
      task = page.render({ canvasContext: canvas.current.getContext("2d")!, viewport });
      await task.promise;
    })().catch(() => {
      /* cancelled: the page went out of view or changed size */
    });
    return () => {
      closed = true;
      task?.cancel();
    };
  }, [near, doc, number, width]);

  return (
    <div ref={place} className="shrink-0 bg-white shadow" style={{ width, height: width * ratio }}>
      {near && <canvas ref={canvas} role="img" aria-label={`Page ${number} of ${doc.numPages}`} className="block h-full w-full" />}
    </div>
  );
}
