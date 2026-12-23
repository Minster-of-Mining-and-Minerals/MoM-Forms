"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Download, Paperclip, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { SortTh, useUrlSort } from "@/components/common/sorting";
import { DEFAULT_PAGE_SIZE, PAGE_SIZES, TablePager } from "@/components/common/TablePager";
import { usePermissions } from "@/hooks/usePermissions";
import { useGetFormsQuery } from "@/redux/api/formApi";
import { useGetSubmissionsQuery } from "@/redux/api/submissionApi";
import { shownValue } from "@/features/forms/component/FormRenderer";
import { formatDateTime } from "@/utils/date";
import { downloadProtected } from "@/utils/authDownload";
import FileViewer from "./FileViewer";

/** Columns shown in the table (the rest are in the detail page and the Excel file). */
const TABLE_TYPES = new Set(["text", "phone", "email", "select", "number"]);
const MAX_COLUMNS = 6;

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

  const setParams = (changes: Record<string, string | null>, keepPage = false) => {
    const p = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    if (!keepPage) p.delete("page");
    const qs = p.toString();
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
  const columns = questions.filter((q) => TABLE_TYPES.has(q.type)).slice(0, MAX_COLUMNS);
  const selectQuestions = questions.filter((q) => q.type === "select" || q.type === "checkboxes");
  const filtering = !!(search || from || to || Object.keys(filters).length);

  const [viewing, setViewing] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const exportXlsx = async () => {
    setExporting(true);
    try {
      const p = new URLSearchParams();
      for (const [k, v] of Object.entries(query)) if (v !== undefined && k !== "page" && k !== "limit") p.set(k, String(v));
      const form = forms?.find((f) => f.form_id === formId);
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold text-primary">Responses</h1>
          <p className="text-sm text-slate-600">
            {data ? (
              filtering ? (
                <>
                  {data.total} of {data.totals.all} responses match
                </>
              ) : (
                <>
                  {data.totals.all} response{data.totals.all === 1 ? "" : "s"}
                </>
              )
            ) : (
              " "
            )}
          </p>
        </div>
        {canExport && (
          <Button className="gap-2" onClick={exportXlsx} disabled={exporting || !data?.total}>
            <Download className="h-4 w-4" /> {exporting ? "Preparing…" : filtering ? "Export these to Excel" : "Export to Excel"}
          </Button>
        )}
      </div>

      {/* ---------- filters ---------- */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <label className="space-y-1 text-xs font-medium text-slate-600">
          Form
          <select className="block h-9 w-56 rounded-md border border-input bg-white px-2 text-sm text-slate-900" value={formId} onChange={(e) => showForm(e.target.value)}>
            {forms.map((f) => (
              <option key={f.form_id} value={f.form_id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-[220px] flex-1 space-y-1 text-xs font-medium text-slate-600">
          Search
          <span className="relative block">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input className="pl-8" placeholder="Name, phone, email, reference…" value={searchBox} onChange={(e) => setSearchBox(e.target.value)} />
          </span>
        </label>
        <label className="space-y-1 text-xs font-medium text-slate-600">
          From
          <Input type="date" className="w-40" value={from} onChange={(e) => setParams({ from: e.target.value || null })} />
        </label>
        <label className="space-y-1 text-xs font-medium text-slate-600">
          To
          <Input type="date" className="w-40" value={to} onChange={(e) => setParams({ to: e.target.value || null })} />
        </label>
        {selectQuestions.map((q) => (
          <label key={q.key} className="space-y-1 text-xs font-medium text-slate-600">
            {q.label || q.label_am}
            <select className="block h-9 max-w-[220px] rounded-md border border-input bg-white px-2 text-sm text-slate-900" value={filters[`a.${q.key}`] ?? ""} onChange={(e) => setParams({ [`a.${q.key}`]: e.target.value || null })}>
              <option value="">All</option>
              {(q.options ?? []).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label || o.label_am}
                </option>
              ))}
            </select>
          </label>
        ))}
        {filtering && (
          <Button variant="ghost" size="sm" className="gap-1" onClick={() => showForm(formId)}>
            <X className="h-3.5 w-3.5" /> Clear
          </Button>
        )}
      </div>

      {/* ---------- table ---------- */}
      {isLoading ? (
        <Loading01 />
      ) : isError ? (
        <p className="p-6 text-center text-red-600">Could not load the responses.</p>
      ) : !data?.results.length ? (
        <p className="rounded-xl border border-dashed bg-white p-10 text-center text-slate-500">{filtering ? "No response matches." : "No responses yet."}</p>
      ) : (
        <div className={`overflow-x-auto rounded-xl border border-slate-200 bg-white ${isFetching ? "opacity-60" : ""}`}>
          <table className="w-full text-sm">
            <thead className="bg-primary text-left text-xs uppercase tracking-wide text-white">
              <tr>
                <th className="w-12 px-3 py-2 text-right">No.</th>
                <SortTh label="Reference" sortKey="reference_no" sort={sort} onSort={toggle} className="px-3 py-2" />
                <SortTh label="Submitted" sortKey="submitted_at" sort={sort} onSort={toggle} className="px-3 py-2" />
                {columns.map((q) => (
                  <SortTh key={q.key} label={q.label || q.label_am} sortKey={`a.${q.key}`} sort={sort} onSort={toggle} className="px-3 py-2" align={q.type === "number" ? "right" : "left"} />
                ))}
                <th className="sticky right-0 bg-primary px-3 py-2">Files</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.results.map((r, i) => {
                const href = `/responses/${r.submission_id}`;
                return (
                  <tr key={r.submission_id} className="group cursor-pointer bg-white even:bg-slate-50 hover:bg-slate-100" onClick={() => router.push(href)}>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-500">{(data.currentPage - 1) * data.limit + i + 1}</td>
                    <td className="whitespace-nowrap px-3 py-2 font-mono font-semibold text-primary">
                      <Link href={href} onClick={(e) => e.stopPropagation()}>
                        {r.reference_no}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-600">{formatDateTime(r.submitted_at)}</td>
                    {columns.map((q) => (
                      <td key={q.key} className={`max-w-[240px] truncate px-3 py-2 ${q.type === "number" ? "text-right tabular-nums" : ""}`}>
                        {shownValue(q as any, r.answers[q.key], "en") || <span className="text-slate-300">—</span>}
                      </td>
                    ))}
                    {/* Not part of the row's link: a click here opens the documents over the table */}
                    <td className="sticky right-0 bg-white px-3 py-1 group-even:bg-slate-50 group-hover:bg-slate-100" onClick={(e) => r.file_count > 0 && e.stopPropagation()}>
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
