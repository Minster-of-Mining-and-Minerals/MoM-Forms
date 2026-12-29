"use client"

import { useState } from "react";
import { useParams } from "next/navigation";
import { useBreadcrumbTitleEffect } from "@/hooks/useBreadcrumbTitleEffect";
import { useGetUserByIdQuery, useResetUserPasswordMutation } from "@/redux/api/userApi";
import { formatCalendarDate, formatDateTime } from "@/utils/date";
import { KeyRound } from "lucide-react";
import { UserAvatar } from "@/components/common/UserAvatar";
import { getFileUrl } from "@/utils/fileUrl";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { TemporaryPasswordDialog } from "@/components/common/modals/TemporaryPasswordDialog";
import { SessionsCard } from "@/components/common/SessionsCard";
import { toast } from "react-toastify";

const UserViewPage = () => {
    const { userId } = useParams();
    const { data: user, isLoading, isError, refetch } =
        useGetUserByIdQuery(userId as string);
    useBreadcrumbTitleEffect(user?.full_name, userId as string);
    const [resetUserPassword, { isLoading: isResetting }] = useResetUserPasswordMutation();
    const [showResetConfirm, setShowResetConfirm] = useState(false);
    const [tempPassword, setTempPassword] = useState<{ password: string; email?: string } | null>(null);

    const handleConfirmReset = async () => {
        if (!user) return;
        try {
            const res = await resetUserPassword(user.user_id).unwrap();
            toast.success(res.message || "Password reset.");
            setTempPassword({
                password: res.temporary_password || "",
                email: user.email,
            });
            setShowResetConfirm(false);
            refetch();
        } catch (err: any) {
            toast.error(err?.data?.message || err?.message || "Failed to reset password");
        }
    };

    if (isLoading) return <p>Loading user...</p>;
    if (isError) return <p>Failed to load user</p>;

    const mappedUser = user ?
        {
            id: user.user_id,
            name: user.full_name,
            email: user.email,
            phone: user.phone_number,
            status: user.is_active ? "Active" : "Inactive",
            firstLogin: user.is_first_logged_in,
            userType: user.userType?.name,
            roles: user.roles?.map((role) => role.name),
            createdAt: formatDateTime(user.created_at),
        }
        : null

    if (!mappedUser) return <p>No user found</p>

    return (
        <div className="min-h-screen w-full bg-[#F9FBFC] p-6">
            <div className="w-full mx-auto space-y-6">

                <div className="bg-white w-full rounded-xl border shadow-sm">
                    {/* Header */}
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b px-6 py-4">
                        <div className="flex items-center gap-4">
                            {/* Profile photo (opens full size), or the initials */}
                            {user?.profileImage?.file_path ? (
                                <a
                                    href={getFileUrl(user.profileImage.file_path)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label={`Open the photo of ${mappedUser.name}`}
                                    title="Open the photo"
                                    className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                                >
                                    <UserAvatar name={mappedUser.name} photoPath={user.profileImage.file_path} className="h-20 w-20 border" textClassName="text-2xl" />
                                </a>
                            ) : (
                                <UserAvatar name={mappedUser.name} className="h-20 w-20 border" textClassName="text-2xl" />
                            )}

                            <div>
                                <h2 className="text-xl font-semibold text-primary">
                                    {mappedUser.name}
                                </h2>
                                <p className="text-sm text-gray-600">{mappedUser.email}</p>
                            </div>
                        </div>

                        <Button
                            variant="outline"
                            onClick={() => setShowResetConfirm(true)}
                            className="gap-2 border-amber-300 text-amber-700 hover:bg-amber-50"
                        >
                            <KeyRound className="h-4 w-4" />
                            Reset Password
                        </Button>
                    </div>

                    {/* User Details */}
                    <div className="px-6 py-6">
                        <h3 className="font-semibold mb-4 text-primary">User Details</h3>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">


                            <div>
                                <p className="text-gray-500">Phone</p>
                                <p className="font-medium">{mappedUser.phone || "—"}</p>
                            </div>

                            <div>
                                <p className="text-gray-500">Status</p>
                                <p className="font-medium">
                                    {mappedUser.status}
                                </p>
                            </div>

                            <div>
                                <p className="text-gray-500">User Type</p>
                                <p className="font-medium">{mappedUser.userType}</p>
                            </div>

                            <div>
                                <p className="text-gray-500">Roles</p>
                                <p className="font-medium">
                                    {mappedUser.roles?.join(", ")}
                                </p>
                            </div>

                            <div>
                                <p className="text-gray-500">Forms</p>
                                <p className="break-words font-medium">
                                    {user?.sees_all_forms ? "All forms" : user?.forms?.length ? user.forms.map((f) => f.name).join(", ") : "None assigned"}
                                </p>
                            </div>


                            <div>
                                <p className="text-gray-500">Created At</p>
                                <p className="font-medium">{mappedUser.createdAt}</p>
                            </div>
                        </div>
                    </div>

                    {/* Signed-in devices; an administrator can sign the user out everywhere */}
                    <div className="border-t px-6 py-6">
                        <SessionsCard userId={String(userId)} userName={mappedUser.name} canSignOut />
                    </div>
                </div>

                {/* Reset Password Confirmation Dialog */}
                <Dialog open={showResetConfirm} onOpenChange={(open) => !open && setShowResetConfirm(false)}>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2">
                                <KeyRound className="h-5 w-5 text-amber-600" />
                                Reset User Password
                            </DialogTitle>
                            <DialogDescription className="space-y-2 pt-2 text-left">
                                <span>
                                    Are you sure you want to reset the password for{" "}
                                    <strong className="text-primary">{mappedUser.name}</strong> ({mappedUser.email})?
                                </span>
                                <span className="block text-xs text-slate-500">
                                    A new temporary password will be made and shown to you; the user will be required to change it upon their next login.
                                </span>
                            </DialogDescription>
                        </DialogHeader>
                        <DialogFooter className="gap-2 sm:gap-0 pt-4">
                            <Button variant="outline" onClick={() => setShowResetConfirm(false)} disabled={isResetting}>
                                Cancel
                            </Button>
                            <Button
                                onClick={handleConfirmReset}
                                disabled={isResetting}
                                className="bg-amber-600 hover:bg-amber-700 text-white"
                            >
                                {isResetting ? "Resetting..." : "Reset Password"}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>

                <TemporaryPasswordDialog
                    password={tempPassword?.password ?? null}
                    email={tempPassword?.email}
                    onClose={() => setTempPassword(null)}
                />
            </div>
        </div>

    )
}

export default UserViewPage
