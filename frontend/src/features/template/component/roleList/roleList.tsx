"use client";

import { useEffect, useState } from "react";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Download, Plus, Eye } from "lucide-react";

import { useGetRolesQuery } from "@/redux/api/roleApi";
import type { Role } from "@/redux/types/auth";
import type { FilterField, ActionButton } from "@/types/tableLayout";
import { useRouter, useSearchParams } from "next/navigation";
import { usePermissions } from "@/hooks/usePermissions";
import { useLocalSort } from "@/components/common/sorting";

const columns: ColumnDef<Role>[] = [
  {
    accessorKey: "name",
    header: "Role Name",
    meta: { sortKey: "name" },
    cell: ({ row }) => (
      <span className="font-medium text-primary">{row.getValue("name")}</span>
    ),
  },
  {
    accessorKey: "description",
    header: "Description",
    meta: { sortKey: "description" },
  },
  {
    accessorKey: "is_active",
    header: "Status",
    meta: { sortKey: "is_active" },
    cell: ({ row }) => {
      const isActive = row.getValue("is_active") as boolean;
      return (
        <Badge status={isActive ? "active" : "inactive"}>
          {isActive ? "Active" : "Inactive"}
        </Badge>
      );
    },
  },
];

const getColumns = (onView: (role: Role) => void): ColumnDef<Role>[] => [
  columns[0],
  ...columns.slice(1),
  {
    id: "actions",
    header: "Actions",
    cell: ({ row }) => (
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() => onView(row.original)}
        >
          <Eye className="h-4 w-4" />
          View
        </Button>
      </div>
    ),
  },
];

export default function RoleList() {
  const { data = [], isLoading, isError, refetch } = useGetRolesQuery();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { can } = usePermissions();
  // Pagination states
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(10);

  const handlePagination = (index: number, size: number) => {
    setPageIndex(index);
    setPageSize(size);
  };

  // Filters
  const [statusFilter, setStatusFilterState] = useState("all");
  const setStatusFilter = (next: string) => {
    setStatusFilterState(next);
    setPageIndex(0);
  };
  const activeRoles = data.filter((r) => r.is_active === true).length;

  const filters: FilterField[] = [
    {
      key: "status",
      label: "Status",
      type: "segmented",
      inline: true,
      value: statusFilter,
      defaultValue: "all",
      onChange: setStatusFilter,
      options: [
        { label: "All", value: "all", count: data.length },
        { label: "Active", value: "active", count: activeRoles },
        { label: "Inactive", value: "inactive", count: data.length - activeRoles },
      ],
    },
  ];

  // Actions
  const actions: ActionButton[] = [
    {
      label: "Export",
      icon: <Download className="h-4 w-4" />,
      variant: "outline",
      onClick: () => console.log("Export clicked"),
      permissions: ["DATA:EXPORT"],
    },
    {
      label: "New Role",
      icon: <Plus className="h-4 w-4" />,
      variant: "default",
      onClick: () => router.push("roles/new"),
      permissions: ["ROLES:CREATE"],
    },
  ];

  // Apply filters locally (client-side): status and the search box (name or description)
  const term = (searchParams.get("search") || "").trim().toLowerCase();
  const matching = data.filter((role) => {
    if (statusFilter === "active" && role.is_active !== true) return false;
    if (statusFilter === "inactive" && role.is_active !== false) return false;
    return !term || [role.name, role.description].some((v) => v?.toLowerCase().includes(term));
  });
  // Column sort, in the browser (the list is loaded whole)
  const { sort, toggle: toggleSort, sorted: filteredData } = useLocalSort(matching, {
    name: (r) => r.name,
    description: (r) => r.description,
    is_active: (r) => r.is_active,
  });
  useEffect(() => setPageIndex(0), [term, sort?.key, sort?.order]);

  // Pagination slice
  const paginatedData = filteredData.slice(
    pageIndex * pageSize,
    pageIndex * pageSize + pageSize
  );

  return (
    <TableLayout
      title="Role Management"
      description="View and manage user roles"
      actions={actions}
      filters={filters}
      filterColumnsPerRow={2}
    >
      <DataTable
        columns={getColumns((role) => router.push(`/users/roles/${role.role_id}`))}
        data={paginatedData}
        totalPageCount={Math.ceil(filteredData.length / pageSize)}
        handlePagination={handlePagination}
        tablePageSize={pageSize}
        currentIndex={pageIndex}
        sort={sort}
        onSort={toggleSort}
      />
    </TableLayout>
  );
}
