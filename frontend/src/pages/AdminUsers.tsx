import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { UserX } from "lucide-react";
import { getAdminUsers } from "@/api/admin";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { HackathonPagination } from "@/components/hackathon/HackathonPagination";
import type { AdminUser } from "@/types/admin";

// Page 1 and an empty search are left out of the URL.
function toParams(page: number, search: string) {
  const params: Record<string, string> = {};
  if (search) params.search = search;
  if (page > 1) params.page = String(page);
  return params;
}

export default function AdminUsers() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const limit = 20;

  // Page and search live in the URL, so the edit page can send the admin
  // back to the same place.
  const rawPage = Number(searchParams.get("page") ?? 1);
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const urlSearch = searchParams.get("search") ?? "";
  const [search, setSearch] = useState(urlSearch);

  useEffect(() => {
    const timer = setTimeout(() => {
      const nextSearch = search.trim();
      // A new search has its own pages, so start from the first one.
      if (nextSearch !== urlSearch)
        setSearchParams(toParams(1, nextSearch), { replace: true });
    }, 350);

    return () => clearTimeout(timer);
  }, [search, urlSearch, setSearchParams]);

  const usersQuery = useQuery({
    queryKey: ["admin-users", { page, limit, search: urlSearch }],
    queryFn: () =>
      getAdminUsers({ page, limit, search: urlSearch || undefined }),
    placeholderData: keepPreviousData,
  });

  const data = usersQuery.data;
  const totalPages = data ? Math.ceil(data.total / limit) : 0;
  const isPlaceholderData = usersQuery.isPlaceholderData;

  // The page can disappear, e.g. after deleting its last user: go to the last
  // page that still exists.
  useEffect(() => {
    if (!isPlaceholderData && totalPages > 0 && page > totalPages)
      setSearchParams(toParams(totalPages, urlSearch), { replace: true });
  }, [isPlaceholderData, totalPages, page, urlSearch, setSearchParams]);

  const returnTo = location.pathname + location.search;
  const editLink = (user: AdminUser, className?: string) => (
    <Link
      to={`/admin/users/${user.id}/edit`}
      state={{ returnTo }}
      className={buttonVariants({ variant: "outline", size: "sm", className })}
      aria-label={`Edit ${user.username}`}
    >
      Edit
    </Link>
  );
  const roleLabel = (user: AdminUser) =>
    user.role === "ROLE_ADMIN" ? "Admin" : "User";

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
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
          <div className="flex items-center justify-between border-b border-border px-6 py-4">
            <h2 className="text-lg font-semibold text-foreground">Users</h2>
            <span className="text-sm text-muted-foreground">
              {usersQuery.data.total} users
            </span>
          </div>

          {usersQuery.data.total === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
              <UserX size={40} className="text-muted-foreground" />
              <p className="text-base font-semibold text-foreground">
                No users found
              </p>
            </div>
          ) : (
            <>
              {/* Mobile and tablet: cards */}
              <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 lg:hidden">
                {usersQuery.data.data.map((user) => (
                  <article
                    key={user.id}
                    className="flex min-w-0 flex-col gap-3 rounded-lg border border-border p-4"
                  >
                    <h3 className="break-words text-sm font-semibold text-foreground">
                      {user.username}
                    </h3>

                    <dl className="space-y-2 text-sm">
                      {[
                        ["Name", user.fullName],
                        ["Email", user.email],
                        ["Role", roleLabel(user)],
                      ].map(([label, value]) => (
                        <div key={label} className="flex justify-between gap-3">
                          <dt className="text-muted-foreground">{label}</dt>
                          <dd className="min-w-0 break-words text-right">
                            {value}
                          </dd>
                        </div>
                      ))}
                    </dl>

                    {editLink(user, "mt-auto w-full")}
                  </article>
                ))}
              </div>

              {/* Desktop: table */}
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full text-left text-sm">
                  <thead className="bg-muted/50 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <tr>
                      {[
                        "Username",
                        "Full name",
                        "Email",
                        "Role",
                        "Actions",
                      ].map((heading) => (
                        <th key={heading} scope="col" className="px-6 py-4">
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {usersQuery.data.data.map((user) => (
                      <tr
                        key={user.id}
                        className="transition-colors hover:bg-muted/50"
                      >
                        <td className="px-6 py-4 font-medium text-foreground">
                          {user.username}
                        </td>
                        <td className="px-6 py-4 text-muted-foreground">
                          {user.fullName}
                        </td>
                        <td className="px-6 py-4 break-all text-muted-foreground">
                          {user.email}
                        </td>
                        <td className="px-6 py-4 text-muted-foreground">
                          {roleLabel(user)}
                        </td>
                        <td className="px-6 py-4">{editLink(user)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {data && data.total > limit && (
        <HackathonPagination
          currentPage={page}
          totalPages={totalPages}
          onPageChange={(newPage) =>
            setSearchParams(toParams(newPage, urlSearch))
          }
        />
      )}
    </section>
  );
}
