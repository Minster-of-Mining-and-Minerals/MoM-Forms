"use client";

/**
 * Column sorting for every table.
 * Click a header: A→Z (or smallest first), click again: Z→A, a third time: back to the normal order.
 *  - useUrlSort: the sort is kept in the page address (?sort=&order=) and sent to the server,
 *    for lists that load page by page.
 *  - useLocalSort: the rows are sorted in the browser, for lists that load everything at once.
 *  - SortTh / SortButton: the clickable header with its arrow.
 */
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

export type SortOrder = "asc" | "desc";
export type SortState = { key: string; order: SortOrder } | null;

/** None → ascending → descending → none. */
export const nextSort = (current: SortState, key: string): SortState => {
  if (!current || current.key !== key) return { key, order: "asc" };
  if (current.order === "asc") return { key, order: "desc" };
  return null;
};

/** For the <th aria-sort> attribute. */
export const ariaSort = (sort: SortState, key: string): "ascending" | "descending" | "none" =>
  sort?.key === key ? (sort.order === "asc" ? "ascending" : "descending") : "none";

/** Sort state in the page address. Changing it goes back to page 1. */
export function useUrlSort(allowed?: readonly string[]) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const key = params.get("sort") ?? "";
  const valid = !!key && (!allowed || allowed.includes(key));
  const sort: SortState = valid ? { key, order: params.get("order") === "desc" ? "desc" : "asc" } : null;
  const toggle = useCallback(
    (k: string) => {
      const next = nextSort(sort, k);
      const p = new URLSearchParams(params.toString());
      if (next) {
        p.set("sort", next.key);
        p.set("order", next.order);
      } else {
        p.delete("sort");
        p.delete("order");
      }
      p.delete("page");
      const qs = p.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [sort, params, router, pathname],
  );
  /** What to send to the API: { sort, order } or nothing. */
  const query = sort ? { sort: sort.key, order: sort.order } : {};
  return { sort, toggle, query };
}

type Getter<T> = (row: T) => unknown;

const isEmpty = (v: unknown) => v === null || v === undefined || v === "" || (typeof v === "number" && Number.isNaN(v));

/** Compares two values: numbers and dates by size, text the way people read it ("Team 2" before "Team 12"). */
export const compareValues = (a: unknown, b: unknown): number => {
  if (typeof a === "number" && typeof b === "number") return a - b;
  // Yes/no columns are Active / Inactive: A→Z puts Active (true) first, as the words read
  if (typeof a === "boolean" && typeof b === "boolean") return Number(b) - Number(a);
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
};

/** The rows sorted by one column; empty values always last. The original order breaks ties. */
export function sortRows<T>(rows: readonly T[], sort: SortState, getters: Record<string, Getter<T>>): T[] {
  const get = sort ? getters[sort.key] : undefined;
  if (!sort || !get) return [...rows];
  const sign = sort.order === "desc" ? -1 : 1;
  return rows
    .map((row, i) => ({ row, i, v: get(row) }))
    .sort((x, y) => {
      const ex = isEmpty(x.v);
      const ey = isEmpty(y.v);
      if (ex || ey) return ex === ey ? x.i - y.i : ex ? 1 : -1;
      return sign * compareValues(x.v, y.v) || x.i - y.i;
    })
    .map((x) => x.row);
}

/** Sorting in the browser, for lists that are loaded whole. */
export function useLocalSort<T>(rows: readonly T[] | undefined, getters: Record<string, Getter<T>>, initial: SortState = null) {
  const [sort, setSort] = useState<SortState>(initial);
  const toggle = useCallback((key: string) => setSort((s) => nextSort(s, key)), []);
  // The getters are usually written inline; the sort only depends on the rows and the chosen column
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sorted = useMemo(() => sortRows(rows ?? [], sort, getters), [rows, sort]);
  return { sort, toggle, sorted };
}

/** A header's label with its sort arrow. */
export function SortButton({
  label,
  sortKey,
  sort,
  onSort,
  align = "left",
  className,
}: {
  label: ReactNode;
  sortKey: string;
  sort: SortState;
  onSort: (key: string) => void;
  align?: "left" | "right";
  className?: string;
}) {
  const on = sort?.key === sortKey;
  const Icon = !on ? ChevronsUpDown : sort.order === "asc" ? ArrowUp : ArrowDown;
  const text = typeof label === "string" ? label : "this column";
  const next = !on ? "A to Z" : sort.order === "asc" ? "Z to A" : "the normal order";
  return (
    <button
      type="button"
      onClick={() => onSort(sortKey)}
      title={`Sort by ${text.toLowerCase()}: ${next}`}
      className={cn(
        // Keeps the header's own letters (some headers are in capitals)
        "group inline-flex items-center gap-1 rounded-sm text-left [text-transform:inherit] [letter-spacing:inherit] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400",
        align === "right" && "flex-row-reverse",
        className,
      )}
    >
      <span>{label}</span>
      <Icon aria-hidden className={cn("h-3.5 w-3.5 shrink-0", on ? "opacity-100" : "opacity-40 group-hover:opacity-80")} />
    </button>
  );
}

/** A table header cell that sorts its column. */
export function SortTh({
  label,
  sortKey,
  sort,
  onSort,
  className,
  align = "left",
}: {
  label: ReactNode;
  sortKey: string;
  sort: SortState;
  onSort: (key: string) => void;
  className?: string;
  align?: "left" | "right";
}) {
  return (
    <th aria-sort={ariaSort(sort, sortKey)} className={className}>
      <SortButton label={label} sortKey={sortKey} sort={sort} onSort={onSort} align={align} />
    </th>
  );
}
