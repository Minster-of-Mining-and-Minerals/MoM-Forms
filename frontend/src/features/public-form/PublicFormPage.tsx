"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { notFound } from "next/navigation";
import { CalendarClock, CheckCircle2, Loader2, Lock, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PublicForm, UploadedFile } from "@/redux/types/form";
import { FormFilesApi, FormFilesContext, FormRenderer } from "@/features/forms/component/FormRenderer";
import { Answers, Language, pickText, shownAnswers, validateAnswers } from "@/features/forms/component/formLogic";
import { formatDateTime } from "@/utils/date";
import { clockOffset } from "./countdownTime";
import { CountdownBox, CountdownLine, useReached } from "./Countdown";

/**
 * The public form page: /f/<id>. No account. The server page loads the form first (and answers 404 when it has no page any more). Answers are kept in this browser
 * (localStorage) until they are sent, so a reload or a lost connection doesn't lose them.
 */

const T = {
  title: { en: "Ministry of Mines", am: "ማዕድን ሚኒስቴር" },
  loading: { en: "Loading…", am: "በመጫን ላይ…" },
  network: { en: "No connection. Check your internet and try again.", am: "ግንኙነት የለም። ኢንተርኔትዎን አረጋግጠው እንደገና ይሞክሩ።" },
  retry: { en: "Try again", am: "እንደገና ይሞክሩ" },
  notOpen: { en: "This form has not opened yet.", am: "ቅጹ ገና አልተከፈተም።" },
  opensAt: { en: "It opens on", am: "የሚከፈተው" },
  closed: { en: "This form has closed. Your answers were not sent.", am: "ቅጹ ተዘግቷል። መልሶችዎ አልተላኩም።" },
  closedTitle: { en: "This form is closed", am: "ይህ ቅጽ ተዘግቷል" },
  closedOn: { en: "It closed on", am: "የተዘጋው" },
  received: { en: "If you sent your response before then, we received it.", am: "ከመዘጋቱ በፊት ምላሽዎን ከላኩ ደርሶናል።" },
  notSent: { en: "Your answers were not sent.", am: "መልሶችዎ አልተላኩም።" },
  closesAt: { en: "This form closes on", am: "ቅጹ የሚዘጋው" },
  required: { en: "Questions marked * are required.", am: "* ምልክት ያላቸው ጥያቄዎች ግዴታ ናቸው።" },
  send: { en: "Send", am: "ላክ" },
  sending: { en: "Sending…", am: "በመላክ ላይ…" },
  fix: { en: "Please correct the answers marked in red.", am: "በቀይ የተመለከቱትን መልሶች ያስተካክሉ።" },
  uploading: { en: "Wait until the files have finished uploading.", am: "ፋይሎቹ ተልከው እስኪጨርሱ ይጠብቁ።" },
  done: { en: "Thank you for your submission.", am: "ስለላኩልን እናመሰግናለን።" },
  saved: { en: "Your answers are kept on this phone until you send them.", am: "መልሶችዎ እስኪልኩ ድረስ በዚህ ስልክ ይቀመጣሉ።" },
} as const;

const rnd = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().replace(/-/g, "") : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`);

interface Stored {
  answers: Answers;
  files: Record<string, UploadedFile>;
  upload_token: string;
  client_key: string;
  started_at: number;
}

const storageKey = (slug: string) => `mf.form.${slug}`;
const readStored = (slug: string): Stored | null => {
  try {
    const raw = window.localStorage.getItem(storageKey(slug));
    return raw ? (JSON.parse(raw) as Stored) : null;
  } catch {
    return null;
  }
};

/** Upload with progress (fetch has none). */
const uploadWithProgress = (url: string, data: FormData, onProgress: (pct: number) => void) =>
  new Promise<any>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      const body = xhr.response || {};
      if (xhr.status >= 200 && xhr.status < 300) resolve(body.data);
      else reject(new Error(body.message || "Upload failed."));
    };
    xhr.onerror = () => reject(new Error("network"));
    xhr.send(data);
  });

const newStored = (): Stored => ({ answers: {}, files: {}, upload_token: rnd(), client_key: rnd(), started_at: Date.now() });

/** `initial` is null when the server page could not reach the API; the page then tries from the browser. */
export default function PublicFormPage({ slug, initial }: { slug: string; initial: PublicForm | null }) {
  const [language, setLanguage] = useState<Language>("am");
  const say = (k: keyof typeof T) => T[k][language];
  const [form, setForm] = useState<PublicForm | null>(initial);
  const [loadError, setLoadError] = useState<"not_found" | "network" | null>(null);
  const [stored, setStored] = useState<Stored | null>(null);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [uploads, setUploads] = useState(0);
  const [done, setDone] = useState<{ success_message: string | null; success_message_am: string | null } | null>(null);
  // Server clock minus this device's clock, so a wrong clock here doesn't change the countdown
  const [offset, setOffset] = useState(() => (initial ? Date.parse(initial.server_time) - Date.now() : 0));
  const website = useRef<HTMLInputElement>(null);
  // Whether the form was open on this page (see the closed page)
  const [sawOpen, setSawOpen] = useState(false);
  useEffect(() => {
    if (form?.state === "open") setSawOpen(true);
  }, [form?.state]);

  // Language: remembered on this device
  useEffect(() => {
    try {
      const l = window.localStorage.getItem("mf.language");
      if (l === "en" || l === "am") setLanguage(l);
    } catch {
      /* default Amharic */
    }
  }, []);
  const chooseLanguage = (l: Language) => {
    setLanguage(l);
    setProblems({});
    try {
      window.localStorage.setItem("mf.language", l);
    } catch {
      /* preference only */
    }
  };

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const r = await fetch(`/api/public/forms/${encodeURIComponent(slug)}`, { cache: "no-store" });
      if (r.status === 404) return setLoadError("not_found");
      const body = await r.json();
      if (!r.ok) return setLoadError("network");
      setForm(body.data);
      setStored(readStored(slug) ?? newStored());
    } catch {
      setLoadError("network");
    }
  }, [slug]);
  useEffect(() => {
    if (initial) setStored(readStored(slug) ?? newStored());
    else load();
  }, [load, initial, slug]);

  /** Read the form again without disturbing the page. Returns the HTTP status (0: no connection). */
  const refresh = useCallback(async () => {
    try {
      const sent = Date.now();
      const r = await fetch(`/api/public/forms/${encodeURIComponent(slug)}`, { cache: "no-store" });
      const received = Date.now();
      if (r.ok) {
        const { data } = await r.json();
        setOffset(clockOffset(data.server_time, sent, received));
        setForm(data);
      }
      return r.status;
    } catch {
      return 0;
    }
  }, [slug]);

  // The countdown: to the opening time, then to the closing time
  const counting = !!form?.show_countdown && !done;
  const opensAt = counting && form.state === "not_open_yet" ? form.opens_at : null;
  const closesAt = counting && form.state === "open" ? form.closes_at : null;
  const opened = useReached(opensAt, offset);
  const ended = useReached(closesAt, offset);

  // Set the clock exactly (the first page may have taken long to arrive)
  useEffect(() => {
    if (counting) refresh();
  }, [counting, refresh]);

  // Opening time: ask for the questions until the form opens (at slightly different moments for each visitor)
  useEffect(() => {
    if (!opened) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const ask = async () => {
      const status = await refresh();
      if (stopped) return;
      if (status === 404) setLoadError("not_found");
      else timer = setTimeout(ask, 5000);
    };
    timer = setTimeout(ask, Math.random() * 2000);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [opened, refresh]);

  // Closing time: the answers stay on the page; if the admin moved the closing time, the form goes on
  useEffect(() => {
    if (!ended) return;
    const timer = setTimeout(refresh, Math.random() * 2000);
    return () => clearTimeout(timer);
  }, [ended, refresh]);

  // Keep the answers on this device
  useEffect(() => {
    if (!stored || done) return;
    try {
      window.localStorage.setItem(storageKey(slug), JSON.stringify(stored));
    } catch {
      /* storage full or blocked: answers stay on the page */
    }
  }, [stored, slug, done]);

  const setAnswer = (key: string, value: any) => {
    setStored((s) => (s ? { ...s, answers: { ...s.answers, [key]: value } } : s));
    setProblems((p) => {
      if (!p[key]) return p;
      const next = { ...p };
      delete next[key];
      return next;
    });
  };

  const filesApi: FormFilesApi = useMemo(
    () => ({
      files: stored?.files ?? {},
      upload: async (field, file, onProgress) => {
        if (!stored) throw new Error("Not ready.");
        const data = new FormData();
        data.append("field_key", field.key);
        data.append("upload_token", stored.upload_token);
        data.append("file", file, file.name);
        setUploads((n) => n + 1);
        try {
          const saved: UploadedFile = await uploadWithProgress(`/api/public/forms/${encodeURIComponent(slug)}/files`, data, onProgress);
          setStored((s) => (s ? { ...s, files: { ...s.files, [saved.file_id]: saved } } : s));
          return saved;
        } catch (e: any) {
          throw new Error(e?.message === "network" ? T.network[language] : e?.message);
        } finally {
          setUploads((n) => n - 1);
        }
      },
      remove: async (fileId) => {
        if (!stored) return;
        await fetch(`/api/public/forms/${encodeURIComponent(slug)}/files/${fileId}`, { method: "DELETE", headers: { "X-Upload-Token": stored.upload_token } }).catch(() => {});
        setStored((s) => {
          if (!s) return s;
          const files = { ...s.files };
          delete files[fileId];
          return { ...s, files };
        });
      },
    }),
    [stored, slug, language],
  );

  const scrollToFirst = (keys: string[]) => {
    const first = keys.map((k) => document.getElementById(`answer-${k}`)).find(Boolean);
    first?.scrollIntoView({ behavior: "smooth", block: "center" });
    (first?.querySelector("input,textarea,select,button") as HTMLElement | null)?.focus({ preventScroll: true });
  };

  const submit = async () => {
    if (!form?.definition || !stored || ended) return;
    setMessage(null);
    if (uploads > 0) return setMessage(say("uploading"));
    const found = validateAnswers(form.definition, stored.answers, language);
    setProblems(found);
    if (Object.keys(found).length) {
      setMessage(say("fix"));
      return scrollToFirst(Object.keys(found));
    }
    setSending(true);
    try {
      const r = await fetch(`/api/public/forms/${encodeURIComponent(slug)}/submissions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers: shownAnswers(form.definition, stored.answers),
          upload_token: stored.upload_token,
          client_key: stored.client_key,
          started_at: stored.started_at,
          version_id: form.version_id,
          language,
          website: website.current?.value || "",
        }),
      });
      const body = await r.json().catch(() => ({}));
      if (r.ok) {
        setDone(body.data);
        try {
          window.localStorage.removeItem(storageKey(slug));
        } catch {
          /* nothing kept */
        }
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      if (body.reload) {
        // The form was changed: reload its questions, keeping the answers
        await load();
      }
      if (Array.isArray(body.problems) && body.problems.length) {
        const map: Record<string, string> = {};
        for (const p of body.problems) map[p.key] = language === "am" && body.message_am && body.problems.length === 1 ? body.message_am : p.problem;
        setProblems(map);
        scrollToFirst(Object.keys(map));
      }
      setMessage((language === "am" && body.message_am) || body.message || say("network"));
      if (body.state) {
        // Closed meanwhile: the closing time this page knew may have been changed, so read it again
        setForm((f) => (f ? { ...f, state: body.state, definition: null, closes_at: null } : f));
        refresh();
      }
    } catch {
      setMessage(say("network"));
    } finally {
      setSending(false);
    }
  };

  /* ---------------- layout ---------------- */
  const bar = (look: string) => (
    <header className={`text-white ${look}`}>
      <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-2.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-only.png" alt="" width={36} height={36} className="h-9 w-9 shrink-0 rounded-full bg-white object-contain p-0.5" />
        <span className="min-w-0 flex-1 leading-tight">
          <span lang="am" className="block truncate text-sm font-bold">
            የማዕድን ሚኒስቴር
          </span>
          <span className="block truncate text-xs text-slate-300">Ministry of Mines</span>
        </span>
        <div role="group" aria-label="Language / ቋንቋ" className="flex shrink-0 rounded-lg bg-white/10 p-0.5 text-sm">
          {(["am", "en"] as Language[]).map((l) => (
            <button
              key={l}
              type="button"
              lang={l}
              aria-pressed={language === l}
              onClick={() => chooseLanguage(l)}
              className={`min-h-9 rounded-md px-3 font-semibold ${language === l ? "bg-golden-bright text-primary" : "text-white"}`}
            >
              {l === "am" ? "አማርኛ" : "English"}
            </button>
          ))}
        </div>
      </div>
    </header>
  );

  const shell = (body: React.ReactNode) => (
    <div className="min-h-screen bg-slate-100 font-sans text-slate-900">
      {bar("sticky top-0 z-30 border-b border-white/10 bg-primary")}
      <main className="mx-auto max-w-2xl px-3 py-5 sm:px-4 sm:py-8">{body}</main>
    </div>
  );

  if (loadError === "not_found") notFound();
  if (loadError) {
    return shell(
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center">
        <p className="text-base text-slate-700">{say("network")}</p>
        <Button className="mt-4" onClick={load}>
          {say("retry")}
        </Button>
      </div>,
    );
  }
  // After the closing time, for the days the admin chose (then the link is "page not found"); same background as that page
  if (form?.state === "ended" && !done) {
    // Someone still filling in the form when it closed
    const unsent = sawOpen && Object.keys(stored?.answers ?? {}).length > 0;
    return (
      <div className="flex min-h-screen flex-col bg-primary bg-[url('/images/hero-bg-contours.svg')] bg-cover bg-center font-sans text-white">
        {bar("")}
        <main lang={language} className="flex flex-1 flex-col items-center justify-center px-6 pb-16 pt-6 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-only.png" alt="" width={112} height={112} className="h-28 w-28 object-contain" />
          <h1 className="mt-7 text-4xl font-bold leading-tight sm:text-6xl">{say("closedTitle")}</h1>
          <p className="mt-3.5 max-w-2xl break-words text-xl font-semibold leading-snug text-golden-bright sm:text-2xl">{pickText(form.name, form.name_am, language)}</p>
          {form.closes_at && (
            <p className="mt-4 text-lg text-slate-100">
              {say("closedOn")} <strong className="text-white">{formatDateTime(form.closes_at)}</strong>
            </p>
          )}
          <p role={unsent ? "alert" : undefined} className={`mt-2.5 max-w-md leading-relaxed ${unsent ? "font-semibold text-white" : "text-slate-200"}`}>
            {say(unsent ? "notSent" : "received")}
          </p>
        </main>
      </div>
    );
  }

  if (!form || !stored) {
    return shell(
      <p className="flex items-center justify-center gap-2 py-16 text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin" /> {say("loading")}
      </p>,
    );
  }

  const name = pickText(form.name, form.name_am, language);
  const description = pickText(form.description, form.description_am, language);
  const titleCard = (
    <div className="mb-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <h1 lang={language} className="text-xl font-bold leading-snug text-primary sm:text-2xl">
        {name}
      </h1>
      {description && (
        <p lang={language} className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-slate-700">
          {description}
        </p>
      )}
      {closesAt && !ended && <CountdownBox target={closesAt} offset={offset} kind="closes" language={language} />}
      {opensAt && !opened && <CountdownBox target={opensAt} offset={offset} kind="opens" language={language} />}
      {ended && (
        <p className="mt-3 flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-800">
          <Lock className="h-4 w-4 shrink-0" /> {say("closed")}
        </p>
      )}
      {form.state === "open" && form.closes_at && !closesAt && (
        <p className="mt-3 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">
          <CalendarClock className="h-4 w-4 shrink-0" /> {say("closesAt")} {formatDateTime(form.closes_at)}
        </p>
      )}
    </div>
  );

  if (done) {
    return shell(
      <div role="status" className="rounded-xl border border-green-200 bg-white px-6 py-12 text-center">
        <CheckCircle2 className="mx-auto h-14 w-14 text-green-600" aria-hidden />
        {/* The form's own "After sending" text, when it has one */}
        <h1 lang={language} className="mt-4 whitespace-pre-line text-2xl font-bold text-slate-900">
          {pickText(done.success_message, done.success_message_am, language) || say("done")}
        </h1>
      </div>,
    );
  }

  if (form.state !== "open" || !form.definition) {
    return shell(
      <>
        {titleCard}
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center">
          {form.state === "not_open_yet" ? <CalendarClock className="mx-auto h-10 w-10 text-sky-600" /> : <Lock className="mx-auto h-10 w-10 text-slate-500" />}
          <p className="mt-3 text-lg font-semibold text-slate-900">{form.state === "not_open_yet" ? say("notOpen") : say("closed")}</p>
          {form.state === "not_open_yet" && form.opens_at && (
            <p className="mt-1 text-slate-600">
              {say("opensAt")} <b>{formatDateTime(form.opens_at)}</b>
            </p>
          )}
        </div>
      </>,
    );
  }

  return shell(
    <>
      {titleCard}
      <p className="mb-3 px-1 text-sm text-slate-600">{say("required")}</p>
      <FormFilesContext.Provider value={filesApi}>
        <FormRenderer definition={form.definition} answers={stored.answers} onChange={setAnswer} language={language} problems={problems} />
      </FormFilesContext.Provider>

      {/* Honeypot: hidden from people, filled in only by robots */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="website">Website</label>
        <input ref={website} id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <div className="sticky bottom-0 z-20 -mx-3 mt-5 border-t border-slate-200 bg-white/95 px-3 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
        {closesAt && !ended && <CountdownLine target={closesAt} offset={offset} kind="closes" language={language} />}
        {ended ? (
          <p role="alert" className="mb-2 text-center text-sm font-semibold text-red-700">
            {say("closed")}
          </p>
        ) : message && (
          <p role="alert" className="mb-2 text-sm font-medium text-red-600">
            {message}
          </p>
        )}
        <Button className="h-12 w-full gap-2 text-base" onClick={submit} disabled={sending || ended}>
          {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
          {sending ? say("sending") : say("send")}
        </Button>
        <p className="mt-2 text-center text-xs text-slate-500">{say("saved")}</p>
      </div>
    </>,
  );
}
