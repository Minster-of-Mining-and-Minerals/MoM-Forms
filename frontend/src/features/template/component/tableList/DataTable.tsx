"use client";

import {
	ColumnDef,
	flexRender,
	getCoreRowModel,
	getPaginationRowModel,
	useReactTable,
} from "@tanstack/react-table";

// Update these import paths to match your project structure
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table"; // Update path
import { Button } from "@/components/ui/button"; // Update path
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useEffect } from "react";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select"; // Update path
import {
	DoubleArrowLeftIcon,
	DoubleArrowRightIcon,
} from "@radix-ui/react-icons";
import { ariaSort, SortButton, type SortState } from "@/components/common/sorting";

declare module "@tanstack/react-table" {
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	interface ColumnMeta<TData, TValue> {
		/** The key sent to the sort (server lists) or used by useLocalSort; the header becomes clickable. */
		sortKey?: string;
	}
}

interface DataTableProps<TData, TValue> {
	columns: ColumnDef<TData, TValue>[];
	data: TData[];
	totalPageCount?: number;
	handlePagination: (index: number, pageSize: number) => void;
	tablePageSize: number;
	currentIndex: number;
	/** The column the list is sorted by; headers with meta.sortKey sort when clicked. */
	sort?: SortState;
	onSort?: (key: string) => void;
}

export function DataTable<TData, TValue>({
	columns,
	data,
	totalPageCount = 5,
	handlePagination,
	tablePageSize,
	currentIndex,
	sort = null,
	onSort,
}: DataTableProps<TData, TValue>) {
	const table = useReactTable({
		data,
		columns,
		getCoreRowModel: getCoreRowModel(),
		getPaginationRowModel: getPaginationRowModel(),
		manualPagination: true,
		pageCount: totalPageCount,
		state: {
			pagination: {
				pageIndex: currentIndex,
				pageSize: tablePageSize,
			},
		},
		onPaginationChange: (updater) => {
			if (typeof updater === "function") {
				const newState = updater({
					pageIndex: currentIndex,
					pageSize: tablePageSize,
				});
				handlePagination(newState.pageIndex, newState.pageSize);
			} else {
				handlePagination(updater.pageIndex, updater.pageSize);
			}
		},
	});

	return (
		<div className="w-full space-y-3">
			{/* Phones and tablets: a card for each row. The first column is its title, the buttons go under it. */}
			<ul className="grid gap-3 md:grid-cols-2 lg:hidden">
				{table.getRowModel().rows.map((row) => {
					const cells = row.getVisibleCells();
					const show = (cell: (typeof cells)[number]) => flexRender(cell.column.columnDef.cell, cell.getContext());
					const actions = cells.find((c) => c.column.id === "actions");
					const headings = table.getFlatHeaders();
					return (
						<li key={row.id} className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-4">
							<div className="min-w-0 break-words">{show(cells[0])}</div>
							<dl className="mt-3 grid gap-2 border-t border-slate-100 pt-3 text-sm">
								{cells.slice(1).filter((c) => c !== actions).map((cell) => {
									const heading = headings.find((h) => h.column.id === cell.column.id);
									return (
										<div key={cell.id} className="grid grid-cols-[minmax(0,2fr)_minmax(0,5fr)] gap-3">
											<dt className="text-slate-600">{heading && flexRender(cell.column.columnDef.header, heading.getContext())}</dt>
											<dd className="min-w-0 break-words text-slate-900">{show(cell)}</dd>
										</div>
									);
								})}
							</dl>
							{actions && <div className="mt-auto flex justify-end pt-3">{show(actions)}</div>}
						</li>
					);
				})}
				{!table.getRowModel().rows.length && <li className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-500 md:col-span-2">No results.</li>}
			</ul>
			{/* System table style: white card, navy header, plain rows with light dividers */}
			<div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white lg:block">
			<Table className="min-w-full">
				<TableHeader>
					{table.getHeaderGroups().map((headerGroup) => (
						<TableRow
							key={headerGroup.id}
							className="border-0 bg-primary hover:bg-primary"
						>
							{headerGroup.headers.map((header) => {
								const sortKey = onSort ? header.column.columnDef.meta?.sortKey : undefined;
								const label = header.isPlaceholder
									? null
									: flexRender(
										header.column.columnDef.header,
										header.getContext()
									);
								return (
									<TableHead
										key={header.id}
										aria-sort={sortKey ? ariaSort(sort, sortKey) : undefined}
										className="h-11 px-4 text-xs font-semibold text-white"
									>
										{sortKey && onSort ? (
											<SortButton label={label} sortKey={sortKey} sort={sort} onSort={onSort} />
										) : (
											label
										)}
									</TableHead>
								);
							})}
						</TableRow>
					))}
				</TableHeader>
				<TableBody>
					{table.getRowModel().rows?.length ? (
						table.getRowModel().rows.map((row) => (
							<TableRow
								key={row.id}
								data-state={row.getIsSelected() ? "selected" : undefined}
								className="border-b border-slate-100 bg-white transition-colors even:bg-slate-50/70 hover:bg-slate-100/70 data-[state=selected]:bg-primary/5"
							>
								{row.getVisibleCells().map((cell) => (
									<TableCell key={cell.id} className="px-4 py-3">
										{flexRender(cell.column.columnDef.cell, cell.getContext())}
									</TableCell>
								))}
							</TableRow>
						))
					) : (
						<TableRow className="hover:bg-transparent">
							<TableCell colSpan={columns.length} className="h-24 text-center text-slate-500">
								No results.
							</TableCell>
						</TableRow>
					)}
				</TableBody>
			</Table>
			</div>
			<div className="flex flex-wrap pb-1 justify-end items-center gap-2">
				<div>
					<Select
						value={`${table.getState().pagination.pageSize}`}
						onValueChange={(value) => {
							table.setPageSize(Number(value));
						}}
					>
						<SelectTrigger className="h-8 w-[70px]">
							<SelectValue placeholder={table.getState().pagination.pageSize} />
						</SelectTrigger>
						<SelectContent side="top">
							{[10, 20, 30, 40, 50, 100, 1000, 2000].map((pageSize) => (
								<SelectItem key={pageSize} value={`${pageSize}`}>
									{pageSize}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
				<div className="flex w-[100px] items-center justify-center text-sm font-medium">
					Page {table.getState().pagination.pageIndex + 1} of{" "}
					{table.getPageCount()}
				</div>
				<div className="flex items-center space-x-2">
					<Button
						variant="outline"
						className="hidden h-8 w-8 p-0 lg:flex"
						onClick={() => table.setPageIndex(0)}
						disabled={!table.getCanPreviousPage()}
					>
						<span className="sr-only">Go to first page</span>
						<DoubleArrowLeftIcon className="h-4 w-4" />
					</Button>
					<Button
						variant="outline"
						className="h-8 w-8 p-0"
						onClick={() => table.previousPage()}
						disabled={!table.getCanPreviousPage()}
					>
						<span className="sr-only">Go to previous page</span>
						<ChevronLeftIcon className="h-4 w-4" />
					</Button>
					<Button
						variant="outline"
						className="h-8 w-8 p-0"
						onClick={() => {
							table.nextPage();
						}}
						disabled={!table.getCanNextPage()}
					>
						<span className="sr-only">Go to next page</span>
						<ChevronRightIcon className="h-4 w-4" />
					</Button>
					<Button
						variant="outline"
						className="hidden h-8 w-8 p-0 lg:flex"
						onClick={() => table.setPageIndex(table.getPageCount() - 1)}
						disabled={!table.getCanNextPage()}
					>
						<span className="sr-only">Go to last page</span>
						<DoubleArrowRightIcon className="h-4 w-4" />
					</Button>
				</div>
			</div>
		</div>
	);
}

