export interface BreadcrumbItem {
    title: string;
    path: string;
}

export const breadcrumbConfig: Record<string, BreadcrumbItem[]> = {
    "/responses": [{ title: "Responses", path: "/responses" }],
    "/responses/[submissionId]": [
        { title: "Responses", path: "/responses" },
        { title: "Response", path: "/responses/[submissionId]" },
    ],
    "/forms": [{ title: "Forms", path: "/forms" }],
    "/forms/[formId]": [
        { title: "Forms", path: "/forms" },
        { title: "Form", path: "/forms/[formId]" },
    ],
    "/profile": [{ title: "My Profile", path: "/profile" }],
    "/audit-log": [{ title: "Audit Log", path: "/audit-log" }],
    "/notifications": [{ title: "Notifications", path: "/notifications" }],
    "/users/list": [{ title: "Users", path: "/users/list" }],
    "/users/list/[userId]": [
        { title: "Users", path: "/users/list" },
        { title: "User", path: "/users/list/[userId]" },
    ],
    "/users/permissions": [
        { title: "Users", path: "/users/list" },
        { title: "Permissions", path: "/users/permissions" },
    ],
    "/users/roles": [
        { title: "Users", path: "/users/list" },
        { title: "Roles", path: "/users/roles" },
    ],
    "/users/roles/new": [
        { title: "Users", path: "/users/list" },
        { title: "Roles", path: "/users/roles" },
        { title: "New Role", path: "/users/roles/new" },
    ],
    "/users/roles/[id]": [
        { title: "Users", path: "/users/list" },
        { title: "Roles", path: "/users/roles" },
        { title: "Role", path: "/users/roles/[id]" },
    ],
    "/login": [{ title: "Login", path: "/login" }],
};
