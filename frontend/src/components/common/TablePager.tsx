"use client";

import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Rows per page a table can show (the server allows at most 100) */
export const PAGE_SIZES = [10, 20, 30, 40, 50, 100];
export const DEFAULT_PAGE_SIZE = 20;

/** Under a table: rows per page, "Page 1 of 3" and first / previous / next / last. */
export function TablePager({ page, pages, pageSize, onPage, onPageSize }: { page: number; pages: number; pageSize: number; onPage: (page: number) => void; onPageSize: (size: number) => void }) {
  const last = Math.max(1, pages);
  const button = (label: string, Icon: LucideIcon, to: number, disabled: boolean) => (
    <Button variant="outline" className="h-8 w-8 p-0" title={label} aria-label={label} disabled={disabled} onClick={() => onPage(to)}>
      <Icon className="h-4 w-4" />
    </Button>
  );
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 text-sm">
      <label className="flex items-center gap-2 text-slate-600">
        Rows per page
        <select className="h-8 rounded-md border border-input bg-white px-2 text-slate-900" value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))}>
          {PAGE_SIZES.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <span className="font-medium tabular-nums" aria-live="polite">
        Page {page} of {last}
      </span>
      <div className="flex items-center gap-2">
        {button("First page", ChevronsLeft, 1, page <= 1)}
        {button("Previous page", ChevronLeft, page - 1, page <= 1)}
        {button("Next page", ChevronRight, page + 1, page >= last)}
        {button("Last page", ChevronsRight, last, page >= last)}
      </div>
    </nav>
  );
}
