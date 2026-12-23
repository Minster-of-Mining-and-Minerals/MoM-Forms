"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { CalendarDays, Download, Paperclip, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { SortTh, useUrlSort } from "@/components/common/sorting";
import { DEFAULT_PAGE_SIZE, PAGE_SIZES, TablePager } from "@/components/common/TablePager";
import { usePermissions } from "@/hooks/usePermissions";
import { useGetFormsQuery } from "@/redux/api/formApi";
import { useGetSubmissionsQuery, type SubmissionQuestion } from "@/redux/api/submissionApi";
import { shownValue } from "@/features/forms/component/FormRenderer";
import { formatDate, formatDateTime } from "@/utils/date";
import { downloadProtected } from "@/utils/authDownload";
import FileViewer from "./FileViewer";
import { followUp, lastResponse, shortTime, statusSentence, tableColumns } from "./responsesLogic";

/** Choice questions with their own filter box; the others are behind "More filters" */
const SHOWN_FILTERS = 3;

/** The responses of one form. The filters and the columns come from the questions of the form chosen in the header. */
export default function ResponsesList() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { check } = usePermissions();
  const canExport = check({ allPermissions: ["SUBMISSIONS:EXPORT"] });

  const { data: forms, isLoading: formsLoading } = useGetFormsQuery();
  // Default: the form with the most responses
  const busiest = forms?.length ? [...forms].sort((x, y) => (y.submission_count ?? 0) - (x.submission_count ?? 0))[0].form_id : "";
  const formId = params.get("form") || busiest;
  const page = Math.max(1, Number(params.get("page")) || 1);
  const rows = Number(params.get("rows"));
  const limit = PAGE_SIZES.includes(rows) ? rows : DEFAULT_PAGE_SIZE;
  const from = params.get("from") || "";
  const to = params.get("to") || "";
  const search = params.get("search") || "";
  const filters = useMemo(() => {
    const out: Record<string, string> = {};
    params.forEach((v, k) => {
      if (k.startsWith("a.") && v) out[k] = v;
    });
    return out;
  }, [params]);
  const { sort, toggle, query: sortQuery } = useUrlSort();

  const [searchBox, setSearchBox] = useState(search);
  useEffect(() => setSearchBox(search), [search]);

  // The newest address, also while the page is still moving to it: two quick changes must both count
  const latest = useRef(params.toString());
  useEffect(() => {
    latest.current = params.toString();
  }, [params]);

  const setParams = (changes: Record<string, string | null>, keepPage = false) => {
    const p = new URLSearchParams(latest.current);
    for (const [k, v] of Object.entries(changes)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    if (!keepPage) p.delete("page");
    const qs = p.toString();
    latest.current = qs;
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  /** A form's responses without filters; the chosen page size stays */
  const showForm = (id: string) => router.replace(`${pathname}?form=${id}${limit === DEFAULT_PAGE_SIZE ? "" : `&rows=${limit}`}`);

  // Search as you type, a moment after the last key
  useEffect(() => {
    if (searchBox === search) return;
    const t = setTimeout(() => setParams({ search: searchBox.trim() || null }), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchBox]);

  const query = { form_id: formId, page, limit, search: search || undefined, from: from || undefined, to: to || undefined, ...sortQuery, ...filters };
  const { data, isFetching, isLoading, isError } = useGetSubmissionsQuery(query, { skip: !formId });

  // The last page got empty (another page size, or a response was removed): go to the new last page
  useEffect(() => {
    if (data && !isFetching && data.total > 0 && page > data.totalPages) setParams({ page: String(data.totalPages) }, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, isFetching, page]);

  const questions = data?.questions ?? [];
  const { name, columns } = tableColumns(questions);
  const hasFiles = questions.some((q) => q.type === "file");
  const selectQuestions = questions.filter((q) => q.type === "select" || q.type === "checkboxes");
  const filtering = !!(search || from || to || Object.keys(filters).length);

  const [moreFilters, setMoreFilters] = useState(false);
  // A filter in use always stays in view
  const shownFilters = selectQuestions.filter((q, i) => moreFilters || i < SHOWN_FILTERS || filters[`a.${q.key}`]);
  const form = forms?.find((f) => f.form_id === formId);

  const [viewing, setViewing] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const exportXlsx = async () => {
    setExporting(true);
    try {
      const p = new URLSearchParams();
      for (const [k, v] of Object.entries(query)) if (v !== undefined && k !== "page" && k !== "limit") p.set(k, String(v));
      await downloadProtected(`/submissions/export?${p}`, `${form?.slug || "responses"}.xlsx`);
    } catch (e: any) {
      toast.error(e?.message || "Could not export.");
    } finally {
      setExporting(false);
    }
  };

  if (formsLoading) return <Loading01 />;
  if (!forms?.length) {
    return (
      <div className="rounded-xl border border-dashed p-10 text-center text-slate-600">
        No forms yet. <Link href="/forms" className="font-medium text-primary underline">Create a form</Link> first.
      </div>
    );
  }

  /** An answer in the table, with what was typed after "Other" */
  const cell = (q: SubmissionQuestion, answers: Record<string, any>) => {
    const text = shownValue(q as any, answers[q.key], "en");
    const typed = followUp(q, questions, answers);
    return typed ? `${text}: ${typed}` : text;
  };
  const dates = from && from === to ? formatDate(from) : from && to ? `${formatDate(from)} to ${formatDate(to)}` : from ? `from ${formatDate(from)}` : to ? `until ${formatDate(to)}` : "";
  const control = (on: boolean) => `h-10 rounded-md border px-3 text-sm font-semibold text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${on ? "border-primary bg-primary/10" : "border-slate-300 bg-white"}`;

  return (
    <div className="space-y-4">
      {/* ---------- header: the form, and how many responses it has ---------- */}
      <header className="grid overflow-hidden rounded-2xl bg-primary text-white sm:grid-cols-[150px_minmax(0,1fr)]">
        <p className="flex items-baseline justify-center gap-2 bg-black/25 px-3 py-3 text-center sm:flex-col sm:items-center sm:justify-center sm:gap-1" aria-live="polite">
          <strong className="text-4xl leading-none tabular-nums text-golden-bright sm:text-5xl">{data ? data.total : "…"}</strong>
          <span>{data && filtering ? `of ${data.totals.all} responses` : data?.total === 1 ? "response" : "responses"}</span>
        </p>
        <div className="flex flex-wrap items-end gap-x-6 gap-y-4 p-5 sm:px-6">
          <div className="min-w-0 flex-[1_1_300px]">
            <h1 className="text-sm font-semibold text-slate-200">Responses to</h1>
            <select
              aria-label="Form"
              className="mt-1 h-12 w-full max-w-xl truncate rounded-lg border border-white/50 bg-primary px-3 text-lg font-bold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-golden-bright sm:text-xl"
              value={formId}
              onChange={(e) => showForm(e.target.value)}
            >
              {forms.map((f) => (
                <option key={f.form_id} value={f.form_id}>
                  {f.name}
                </option>
              ))}
            </select>
            <p className="mt-2 text-sm text-slate-200">
              {form && statusSentence(form)} {data && (data.totals.last_at ? `Last response ${lastResponse(data.totals.last_at)}.` : "No responses yet.")}
            </p>
          </div>
          {canExport && (
            <Button className="gap-2 bg-golden-bright font-semibold text-primary hover:bg-golden-bright/90" onClick={exportXlsx} disabled={exporting || !data?.total}>
              <Download className="h-4 w-4" /> {exporting ? "Preparing…" : filtering ? "Export these to Excel" : "Export to Excel"}
            </Button>
          )}
        </div>
      </header>

      {/* ---------- search and filters ---------- */}
      <div className="flex flex-wrap items-center gap-3">
        <span className="relative block min-w-[220px] flex-[1_1_260px]">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-3 z-10 h-4 w-4 text-slate-500" />
          <Input aria-label="Search" className="h-10 border-slate-300 bg-white pl-9" placeholder="Search answers or reference number" value={searchBox} onChange={(e) => setSearchBox(e.target.value)} />
        </span>
        {shownFilters.map((q) => {
          const label = q.label || q.label_am || q.key;
          const value = filters[`a.${q.key}`] ?? "";
          return (
            <select key={q.key} aria-label={label} title={label} className={`max-w-full truncate sm:max-w-[230px] ${control(!!value)}`} value={value} onChange={(e) => setParams({ [`a.${q.key}`]: e.target.value || null })}>
              <option value="">{label}: all</option>
              {(q.options ?? []).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label || o.label_am}
                </option>
              ))}
            </select>
          );
        })}
        {selectQuestions.length > SHOWN_FILTERS && (
          <button type="button" className={control(false)} aria-expanded={moreFilters} onClick={() => setMoreFilters(!moreFilters)}>
            {moreFilters ? "Fewer filters" : "More filters"}
          </button>
        )}
        <Popover>
          <PopoverTrigger className={`inline-flex items-center gap-2 ${control(!!dates)}`}>
            <CalendarDays className="h-4 w-4" aria-hidden /> {dates ? `Sent ${dates}` : "Dates"}
          </PopoverTrigger>
          <PopoverContent align="end" className="w-64 space-y-3">
            <label className="block space-y-1 text-sm font-medium">
              Sent from
              <Input type="date" value={from} max={to || undefined} onChange={(e) => setParams({ from: e.target.value || null })} />
            </label>
            <label className="block space-y-1 text-sm font-medium">
              Sent until
              <Input type="date" value={to} min={from || undefined} onChange={(e) => setParams({ to: e.target.value || null })} />
            </label>
          </PopoverContent>
        </Popover>
        {filtering && (
          <Button variant="ghost" className="gap-1" onClick={() => showForm(formId)}>
            <X className="h-4 w-4" /> Clear
          </Button>
        )}
      </div>

      {/* ---------- table ---------- */}
      {isLoading ? (
        <Loading01 />
      ) : isError ? (
        <p className="p-6 text-center text-red-600">Could not load the responses.</p>
      ) : !data?.results.length ? (
        <p className="rounded-xl border border-dashed bg-white p-10 text-center text-slate-600">{filtering ? "No response matches. Change or clear the filters." : "No responses yet."}</p>
      ) : (
        <div className={`overflow-x-auto rounded-xl border border-slate-200 bg-white ${isFetching ? "opacity-60" : ""}`}>
          <table className="w-full text-sm">
            <thead className="bg-primary text-left text-white">
              <tr>
                <th className="w-12 px-2.5 py-2 text-right">No.</th>
                {name ? (
                  <SortTh label={name.label || name.label_am} sortKey={`a.${name.key}`} sort={sort} onSort={toggle} className="px-2.5 py-2.5" />
                ) : (
                  <SortTh label="Reference" sortKey="reference_no" sort={sort} onSort={toggle} className="px-2.5 py-2.5" />
                )}
                {columns.map((q) => {
                  const text = q.label || q.label_am || q.key;
                  const label = (
                    <span className="line-clamp-2" title={text}>
                      {text}
                    </span>
                  );
                  const place = `max-w-[150px] px-2.5 py-2.5 ${q.type === "number" ? "text-right" : ""}`;
                  // Several answers in one cell have no order
                  return q.type === "checkboxes" ? (
                    <th key={q.key} className={place}>
                      {label}
                    </th>
                  ) : (
                    <SortTh key={q.key} label={label} sortKey={`a.${q.key}`} sort={sort} onSort={toggle} className={place} align={q.type === "number" ? "right" : "left"} />
                  );
                })}
                <SortTh label="Sent" sortKey="submitted_at" sort={sort} onSort={toggle} className="px-2.5 py-2.5" />
                {hasFiles && <th className="sticky right-0 bg-primary px-2.5 py-2.5">Files</th>}
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.results.map((r, i) => {
                const href = `/responses/${r.submission_id}`;
                return (
                  <tr key={r.submission_id} className="group cursor-pointer bg-white even:bg-slate-50 hover:bg-slate-100" onClick={() => router.push(href)}>
                    <td className="px-2.5 py-2 text-right tabular-nums text-slate-500">{(data.currentPage - 1) * data.limit + i + 1}</td>
                    <td className="max-w-[220px] px-2.5 py-2">
                      <Link href={href} onClick={(e) => e.stopPropagation()} className="block truncate rounded font-semibold text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                        {(name && cell(name, r.answers)) || r.reference_no}
                      </Link>
                      {name && <span className="text-xs text-slate-600">{r.reference_no}</span>}
                    </td>
                    {columns.map((q) => (
                      <td key={q.key} title={cell(q, r.answers)} className={`truncate px-2.5 py-2 ${q.type === "long_text" ? "max-w-[320px]" : "max-w-[180px]"} ${q.type === "number" ? "text-right tabular-nums" : ""}`}>
                        {cell(q, r.answers) || <span className="text-slate-300">—</span>}
                      </td>
                    ))}
                    <td className="whitespace-nowrap px-2.5 py-2 text-slate-600" title={formatDateTime(r.submitted_at)}>
                      {shortTime(r.submitted_at)}
                    </td>
                    {/* Not part of the row's link: a click here opens the documents over the table */}
                    {hasFiles && (
                      <td className="sticky right-0 bg-white px-2.5 py-1 group-even:bg-slate-50 group-hover:bg-slate-100" onClick={(e) => r.file_count > 0 && e.stopPropagation()}>
                        {r.file_count > 0 ? (
                          <button
                            type="button"
                            onClick={() => setViewing(r.submission_id)}
                            aria-label={`View the documents of ${r.reference_no}`}
                            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-primary hover:border-primary hover:bg-primary/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          >
                            <Paperclip className="h-3.5 w-3.5" aria-hidden /> View{r.file_count > 1 && ` (${r.file_count})`}
                          </button>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {data && data.results.length > 0 && (
        <TablePager
          page={data.currentPage}
          pages={data.totalPages}
          pageSize={limit}
          onPage={(p) => setParams({ page: String(p) }, true)}
          onPageSize={(n) => setParams({ rows: n === DEFAULT_PAGE_SIZE ? null : String(n) })}
        />
      )}

      {viewing && <FileViewer submissionId={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}
