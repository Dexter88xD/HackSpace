import { useEffect, useState } from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import axios from "axios";
import {
  deleteUser,
  getAdminUsers,
  updateUser,
  updateUserRole,
  type AdminUser,
} from "@/api/admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { HackathonPagination } from "@/components/hackathon/HackathonPagination";
import { revokeApiKey } from "@/api/api-keys";

function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError<{ message?: string | string[] }>(error)) {
    const message = error.response?.data?.message;
    if (Array.isArray(message)) return message.join(". ");
    if (message) return message;
  }
  return fallback;
}

type PendingAction = { user: AdminUser; type: "role" | "delete" | "revoke" };

export default function AdminUsers() {
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  // A copy of the user being edited; the dialog's inputs change it directly.
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const limit = 20;
  const queryClient = useQueryClient();

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      // A new search has its own pages, so start from the first one.
      setPage(1);
    }, 350);

    return () => clearTimeout(timer);
  }, [search]);

  const usersQuery = useQuery({
    queryKey: ["admin-users", { page, limit, search: debouncedSearch }],
    queryFn: () =>
      getAdminUsers({ page, limit, search: debouncedSearch || undefined }),
    placeholderData: keepPreviousData,
  });

  // "me" too, in case admins changed or deleted their own account.
  const refreshUsers = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    void queryClient.invalidateQueries({ queryKey: ["me"] });
    void queryClient.invalidateQueries({ queryKey: ["api-keys", "me"] });
  };

  const editMutation = useMutation({
    mutationFn: ({ id, username, fullName }: AdminUser) =>
      updateUser(id, { username: username.trim(), fullName: fullName.trim() }),
    onSuccess: () => {
      setEditing(null);
      refreshUsers();
    },
  });

  const actionMutation = useMutation({
    mutationFn: async ({ user, type }: PendingAction) => {
      if (type === "delete") return deleteUser(user.id);
      if (type === "revoke") {
        if (user.keyId) await revokeApiKey(user.keyId);
        return;
      }
      await updateUserRole(
        user.id,
        user.role === "ROLE_ADMIN" ? "ROLE_USER" : "ROLE_ADMIN",
      );
    },
    onSuccess: () => {
      setPending(null);
      refreshUsers();
    },
  });

  const openDialog = (user: AdminUser, type: PendingAction["type"]) => {
    actionMutation.reset();
    setPending({ user, type });
  };

  const username = pending?.user.username;
  const dialog =
    pending?.type === "delete"
      ? {
          title: `Delete ${username}?`,
          description:
            "They will no longer be able to sign in. Their teams, messages and submissions are kept.",
          confirm: "Delete",
        }
      : pending?.type === "revoke"
        ? {
            title: `Revoke ${username}'s API key?`,
            description: "They will lose access to public endpoints.",
            confirm: "Revoke Key",
          }
      : pending?.user.role === "ROLE_ADMIN"
        ? {
            title: `Remove ${username} as administrator?`,
            description: "They will lose access to platform administration.",
            confirm: "Remove admin",
          }
        : {
            title: `Make ${username} an administrator?`,
            description:
              "They will be able to manage all hackathons and users.",
            confirm: "Make admin",
          };
  const data = usersQuery.data;

  return (
    <section className="mx-auto w-full max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          User Administration
        </h1>
        <p className="mt-2 text-sm text-muted-foreground sm:text-base">
          View platform users, edit their details, manage administrator access
          and delete accounts.
        </p>
      </div>

      <Input
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Search by username, name or email..."
        aria-label="Search users"
        maxLength={100}
        className="max-w-md"
      />

      {usersQuery.isPending ? (
        <p className="text-muted-foreground">Loading users...</p>
      ) : usersQuery.isError ? (
        <div className="space-y-2">
          <p role="alert" className="text-destructive">
            Could not load users.
          </p>
          <Button variant="outline" onClick={() => void usersQuery.refetch()}>
            Retry
          </Button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-sm">
          <div className="flex items-center justify-between border-b border-border px-6 py-4">
            <h2 className="text-lg font-semibold text-foreground">Users</h2>
            <span className="text-sm text-muted-foreground">
              {usersQuery.data.total} users
            </span>
          </div>

          <table className="w-full text-left text-sm">
            <thead className="text-muted-foreground">
              <tr className="border-b border-border">
                <th className="px-6 py-3 font-medium">Username</th>
                <th className="px-6 py-3 font-medium">Full name</th>
                <th className="px-6 py-3 font-medium">Email</th>
                <th className="px-6 py-3 font-medium">Role</th>
                <th className="px-6 py-3 font-medium">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {usersQuery.data.data.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-8 text-center text-muted-foreground"
                  >
                    No users found.
                  </td>
                </tr>
              )}
              {usersQuery.data.data.map((user) => (
                <tr
                  key={user.id}
                  className="border-b border-border last:border-0"
                >
                  <td className="px-6 py-3 font-medium">{user.username}</td>
                  <td className="px-6 py-3">{user.fullName}</td>
                  <td className="px-6 py-3 break-all">{user.email}</td>
                  <td className="px-6 py-3">
                    {user.role === "ROLE_ADMIN" ? "Admin" : "User"}
                  </td>
                  <td className="space-x-2 px-6 py-3 text-right whitespace-nowrap">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        editMutation.reset();
                        setEditing(user);
                      }}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openDialog(user, "role")}
                    >
                      {user.role === "ROLE_ADMIN"
                        ? "Remove admin"
                        : "Make admin"}
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => openDialog(user, "delete")}
                    >
                      Delete
                    </Button>
                    {user.keyId && 
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => openDialog(user, "revoke")}
                      >
                        Revoke Key
                      </Button>
                    }
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && data.total > limit && (
        <HackathonPagination
          currentPage={page}
          totalPages={Math.ceil(data.total / limit)}
          onPageChange={setPage}
        />
      )}

      <AlertDialog
        open={!!pending}
        onOpenChange={(open) => !open && setPending(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{dialog.title}</AlertDialogTitle>
            <AlertDialogDescription>{dialog.description}</AlertDialogDescription>
          </AlertDialogHeader>
          {actionMutation.isError && (
            <p role="alert" className="text-sm text-destructive">
              {getErrorMessage(
                actionMutation.error,
                "Couldn't update the user. Please try again.",
              )}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={actionMutation.isPending}
              onClick={() => pending && actionMutation.mutate(pending)}
            >
              {actionMutation.isPending ? "Saving..." : dialog.confirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!editing}
        onOpenChange={(open) => !open && setEditing(null)}
      >
        <AlertDialogContent>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (editing) editMutation.mutate(editing);
            }}
            className="space-y-4"
          >
            <AlertDialogHeader>
              <AlertDialogTitle>Edit user</AlertDialogTitle>
              <AlertDialogDescription>
                Change the user's username or full name.
              </AlertDialogDescription>
            </AlertDialogHeader>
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
                  value={editing?.[field] ?? ""}
                  onChange={(event) =>
                    editing &&
                    setEditing({ ...editing, [field]: event.target.value })
                  }
                  required
                />
              </div>
            ))}
            {editMutation.isError && (
              <p role="alert" className="text-sm text-destructive">
                {getErrorMessage(
                  editMutation.error,
                  "Couldn't update the user. Please try again.",
                )}
              </p>
            )}
            <AlertDialogFooter>
              <AlertDialogCancel type="button">Cancel</AlertDialogCancel>
              <AlertDialogAction type="submit" disabled={editMutation.isPending}>
                {editMutation.isPending ? "Saving..." : "Save"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </form>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
