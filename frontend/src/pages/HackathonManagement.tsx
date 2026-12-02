import HackathonTable from "@/components/hackathon/HackathonTable";
import { useQuery } from "@tanstack/react-query";
import { getHackathons, getMyHackathons } from "@/api/hackathon";
import { Plus } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { HackathonPagination } from "@/components/hackathon/HackathonPagination";
import { getMe } from "@/api/auth";
import { buttonVariants } from "@/components/ui/button";
import { HackathonRoleName } from "@/types/hackathon";

const roles = [
  HackathonRoleName.PARTICIPANT,
  HackathonRoleName.JURY,
  HackathonRoleName.ORGANIZER,
] as const;

type Category = (typeof roles)[number] | "ALL";


function HackathonManagement() {
  const [searchParams, setSearchParams] = useSearchParams();

  const rawPage = Number(searchParams.get("page") ?? 1);
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;

  const limit = 12;

  const { data: currentUser } = useQuery({
    queryKey: ["me"],
    queryFn: getMe,
  });


  const userRole = currentUser?.role;

  const isAdmin = userRole === "ROLE_ADMIN"

  const categories = isAdmin ? [...roles, "ALL" as const] : [...roles]; 

  const requestedCategory = searchParams.get("category");
  const selectedCategory: Category
   = categories.includes(requestedCategory as Category)
  ? (requestedCategory as Category)
  : HackathonRoleName.PARTICIPANT;

  const { data, isPending, isError } = useQuery({
    queryKey: ["my-hackathons", selectedCategory, page],
    queryFn: () => 
      selectedCategory === "ALL"
      ? getHackathons({ page, limit})
      : getMyHackathons({ role: selectedCategory, page, limit }),
    enabled: !!userRole,
  });

  const participatingCount = useQuery({
    queryKey: ["hackathon-count", "PARTICIPANT"],
    queryFn: () =>
      getMyHackathons({
        role: HackathonRoleName.PARTICIPANT,
        page: 1,
        limit: 1,
      }),
  });

  const judgingCount = useQuery({
    queryKey: ["hackathon-count", "JURY"],
    queryFn: () =>
      getMyHackathons({
        role: HackathonRoleName.JURY,
        page: 1,
        limit: 1,
      }),
  });

  const organizingCount = useQuery({
    queryKey: ["hackathon-count", "ORGANIZER"],
    queryFn: () =>
      getMyHackathons({
        role: HackathonRoleName.ORGANIZER,
        page: 1,
        limit: 1,
      }),
  });

  const counts = {
    PARTICIPANT: participatingCount.data?.total,
    JURY: judgingCount.data?.total,
    ORGANIZER: organizingCount.data?.total,
  };


  console.log("Selected category:", selectedCategory);
  console.log("User role:", userRole);
  console.log("Hackathons response:", data);
  console.log("Query error:", isError);
  
  return (
    <section className="mx-auto w-full max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            My Hackathons
          </h1>
          <p className="mt-2 text-sm text-muted-foreground sm:text-base">
            {userRole === "ROLE_ADMIN"
              ? "Create and manage all hackathons across the platform."
              : "Create and manage hackathons you organize."}
          </p>
        </div>

        <Link
          to="/hackathons/new"
          state={{ returnTo: "/hackathons" }}
          className={buttonVariants({ variant: "default", size: "lg" })}
        >
          <Plus size={18} />
          Create Hackathon
        </Link>
      </div>

      {/* Category tabs */}
      <div className="flex flex-wrap gap-2">
        {categories.map((category) => (
          <button
            key={category}
            type="button"
            onClick={() =>
              setSearchParams({
                category: category,
                page: "1",
              })
            }
            className={
              selectedCategory === category
                ? "rounded-md bg-primary px-4 py-2 text-primary-foreground"
                : "rounded-md border px-4 py-2"
            }
          >
            <span>
              {category === HackathonRoleName.PARTICIPANT
                ? "Participating"
                : category === HackathonRoleName.JURY
                  ? "Judging"
                  : (category === HackathonRoleName.ORGANIZER)
                      ? "Organising"
                      : "All Hackathons"}
            </span> 
            <span className="ml-2 text-xs opacity-75">
              {category === "ALL" ? "" : (counts[category] ?? "—")}
            </span>
          </button>
        ))}
      </div>

      {isPending ? (
        <p>Loading hackathons...</p>
      ) : isError ? (
        <p role="alert">Failed to load hackathons.</p>
      ) : (
        <HackathonTable
          hackathons={data?.data ?? []}
          total={data?.total ?? 0}
          canEdit={
            selectedCategory === HackathonRoleName.ORGANIZER || (isAdmin && selectedCategory === "ALL")
          }
        />
      )}
      {data && data.total > limit && (
        <HackathonPagination
          currentPage={page}
          totalPages={Math.ceil(data.total / limit)}
          onPageChange={(newPage) =>
            setSearchParams({
              category: selectedCategory,
              page: String(newPage),
            })
          }
        />
      )}
    </section>
  );
}

export default HackathonManagement;
