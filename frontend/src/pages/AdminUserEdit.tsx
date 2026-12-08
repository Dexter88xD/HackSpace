import { useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import axios from "axios";
import {
  deleteUser,
  getAdminUser,
  updateUser,
  updateUserRole,
} from "@/api/admin";
import { revokeApiKey } from "@/api/api-keys";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import ConfirmButton from "@/components/team/ConfirmButton";
import { getReturnTo } from "@/lib/navigation";
import { parseHackathonId } from "@/lib/hackathon-id";
import { shouldRetryQuery } from "@/lib/query-retry";

function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError<{ message?: string | string[] }>(error)) {
    const message = error.response?.data?.message;
    if (Array.isArray(message)) return message.join(". ");
    if (message) return message;
  }
  return fallback;
}

// The key remounts the page when the id changes, so nothing typed or failed
// for one user carries over to another.
export default function AdminUserEdit() {
  const { id } = useParams<{ id: string }>();
  return <EditUser key={id} id={id} />;
}

function EditUser({ id }: { id: string | undefined }) {
  const location = useLocation();
  const returnTo = getReturnTo(location.state?.returnTo, "/admin/users");
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Same rule as hackathon ids: a positive whole number.
  const userId = parseHackathonId(id);

  // Only the fields being typed; null until the admin changes something.
  const [form, setForm] = useState<{
    username: string;
    fullName: string;
  } | null>(null);

  const userQuery = useQuery({
    queryKey: ["admin-user", userId],
    queryFn: () => getAdminUser(userId!),
    enabled: userId !== null,
    retry: shouldRetryQuery,
  });

  // "me" too, in case admins changed or deleted their own account.
  const refreshUsers = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin-users"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-user", userId] }),
      queryClient.invalidateQueries({ queryKey: ["me"] }),
      queryClient.invalidateQueries({ queryKey: ["api-keys", "me"] }),
    ]);

  const saveMutation = useMutation({
    mutationFn: (data: { username: string; fullName: string }) =>
      updateUser(userId!, {
        username: data.username.trim(),
        fullName: data.fullName.trim(),
      }),
    onSuccess: async () => {
      await refreshUsers();
      navigate(returnTo);
    },
  });

  const roleMutation = useMutation({
    mutationFn: () =>
      updateUserRole(
        userId!,
        userQuery.data?.role === "ROLE_ADMIN" ? "ROLE_USER" : "ROLE_ADMIN",
      ),
    onSuccess: refreshUsers,
  });

  const revokeMutation = useMutation({
    mutationFn: (keyId: string) => revokeApiKey(keyId),
    onSuccess: refreshUsers,
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteUser(userId!),
    onSuccess: () => {
      // Leave first so this page doesn't refetch the deleted user.
      navigate(returnTo);
      return refreshUsers();
    },
  });

  // Any save, role change, revoke or delete still running.
  const isBusy = useIsMutating() > 0;

  const actionError = [
    saveMutation,
    roleMutation,
    revokeMutation,
    deleteMutation,
  ].find((mutation) => mutation.isError)?.error;

  const deleteDescription =
    "They will no longer be able to sign in. Their teams, messages and submissions are kept.";

  const backLink = (
    <Link
      to={returnTo}
      className="inline-flex text-sm text-muted-foreground hover:text-foreground hover:underline"
    >
      ← Back to users
    </Link>
  );

  if (userId === null || userQuery.isError) {
    const notFound =
      userId === null ||
      (axios.isAxiosError(userQuery.error) &&
        userQuery.error.response?.status === 404);

    return (
      <section className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center gap-4 px-4 py-12 text-center">
        <h1 role="alert" className="text-2xl font-semibold">
          {notFound ? "User not found" : "Unable to load user"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {notFound
            ? "This user doesn't exist or has been deleted."
            : "Something went wrong while loading the user. Please try again."}
        </p>
        <div className="flex gap-3">
          {backLink}
          {!notFound && (
            <Button size="sm" onClick={() => void userQuery.refetch()}>
              Try again
            </Button>
          )}
        </div>
      </section>
    );
  }

  if (userQuery.isPending) {
    return (
      <section
        role="status"
        aria-live="polite"
        className="flex min-h-[60vh] flex-col items-center justify-center gap-4"
      >
        <Spinner />
        <p className="text-sm text-muted-foreground">Loading user...</p>
      </section>
    );
  }

  const user = userQuery.data;
  const values = form ?? { username: user.username, fullName: user.fullName };
  const isAdmin = user.role === "ROLE_ADMIN";

  return (
    <section className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8">
      <div className="space-y-3">
        {backLink}
        <div>
          <h1 className="text-3xl font-bold">Edit user</h1>
          <p className="mt-1 break-all text-sm text-muted-foreground">
            {user.email} · {isAdmin ? "Admin" : "User"}
          </p>
        </div>
      </div>

      {actionError && (
        <p role="alert" className="text-sm text-destructive">
          {getErrorMessage(
            actionError,
            "Couldn't update the user. Please try again.",
          )}
        </p>
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          saveMutation.mutate(values);
        }}
        className="space-y-4 rounded-xl border border-border bg-card p-6 shadow-sm"
      >
        <h2 className="text-lg font-semibold">Details</h2>
        {(
          [
            ["username", "Username"],
            ["fullName", "Full name"],
          ] as const
        ).map(([field, label]) => (
          <div key={field} className="space-y-2">
            <Label htmlFor={`edit-${field}`}>{label}</Label>
            <Input
              id={`edit-${field}`}
              value={values[field]}
              onChange={(event) =>
                setForm({ ...values, [field]: event.target.value })
              }
              required
            />
          </div>
        ))}
        <div className="flex justify-end gap-2">
          <Link
            to={returnTo}
            className={buttonVariants({ variant: "outline" })}
          >
            Cancel
          </Link>
          <Button type="submit" disabled={isBusy}>
            {saveMutation.isPending ? "Saving..." : "Save"}
          </Button>
        </div>
      </form>

      <div className="space-y-4 rounded-xl border border-border bg-card p-6 shadow-sm">
        <h2 className="text-lg font-semibold">Access</h2>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {isAdmin
              ? "This user can manage all hackathons and users."
              : "This user has no administrator access."}
          </p>
          <ConfirmButton
            label={isAdmin ? "Remove admin" : "Make admin"}
            title={
              isAdmin
                ? `Remove ${user.username} as administrator?`
                : `Make ${user.username} an administrator?`
            }
            description={
              isAdmin
                ? "They will lose access to platform administration."
                : "They will be able to manage all hackathons and users."
            }
            confirmLabel={isAdmin ? "Remove admin" : "Make admin"}
            onConfirm={() => roleMutation.mutate()}
            isPending={roleMutation.isPending}
            disabled={isBusy}
            size="sm"
          />
        </div>
        {user.keyId && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              This user has an active API key.
            </p>
            <ConfirmButton
              label="Revoke key"
              title={`Revoke ${user.username}'s API key?`}
              description="They will lose access to public endpoints."
              confirmLabel="Revoke key"
              onConfirm={() => user.keyId && revokeMutation.mutate(user.keyId)}
              isPending={revokeMutation.isPending}
              disabled={isBusy}
              size="sm"
              destructive
            />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-card p-6 shadow-sm">
        <div>
          <h2 className="text-lg font-semibold">Delete user</h2>
          <p className="text-sm text-muted-foreground">{deleteDescription}</p>
        </div>
        <ConfirmButton
          label={deleteMutation.isPending ? "Deleting..." : "Delete"}
          title={`Delete ${user.username}?`}
          description={deleteDescription}
          confirmLabel="Delete"
          onConfirm={() => deleteMutation.mutate()}
          isPending={deleteMutation.isPending}
          disabled={isBusy}
          size="sm"
          destructive
        />
      </div>
    </section>
  );
}
