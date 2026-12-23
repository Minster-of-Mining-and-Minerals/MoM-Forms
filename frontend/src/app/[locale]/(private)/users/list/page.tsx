"use client";
import InternalUserTable from "@/features/user-management/api/component/InternalUserTable";

// Staff accounts only (applicants register without an account)
function UsersList() {
    return <InternalUserTable />;
}

export default UsersList;
