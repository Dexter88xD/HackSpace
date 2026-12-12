import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import {
  getHackathonDirectory,
  removeHackathonParticipant,
} from "@/api/hackathon-directory";
import {
  cancelJoinRequest,
  deleteTeam,
  getMyJoinRequests,
  removeMember,
  requestToJoin,
  updateTeam,
} from "@/api/team";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "@/components/profile/UserAvatar";
import ConfirmButton from "@/components/team/ConfirmButton";
import CreateTeamForm from "@/components/team/CreateTeamForm";
import { HackathonPhaseName, HackathonRoleName } from "@/types/hackathon";
import type {
  DirectoryPerson,
  HackathonDirectoryProps,
} from "@/types/hackathon-directory";
import type { TeamPayload } from "@/types/team";
import { shouldRetryQuery } from "@/lib/query-retry";

type DirectoryAction =
  | { type: "participant"; userId: number }
  | { type: "member"; teamId: number; userId: number }
  | { type: "delete"; teamId: number }
  | { type: "edit"; teamId: number; values: TeamPayload }
  | { type: "join"; teamId: number }
  | { type: "cancel"; requestId: number };

const roleLabels = {
  [HackathonRoleName.PARTICIPANT]: "Participant",
  [HackathonRoleName.ORGANIZER]: "Organiser",
  [HackathonRoleName.JURY]: "Judge",
  [HackathonRoleName.MENTOR]: "Mentor",
};

const PARTICIPANTS_PER_PAGE = 10;
const TEAMS_PER_PAGE = 5;

function DirectoryPagination({
  page,
  pageSize,
  total,
  onPageChange,
  disabled,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  disabled: boolean;
}) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;

  return (
    <nav
      aria-label="Directory pagination"
      className="flex flex-wrap items-center justify-between gap-3 border-t pt-3"
    >
      <p className="text-sm text-muted-foreground" aria-live="polite">
        Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)}{" "}
        of {total}
      </p>
      {pageCount > 1 && (
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={disabled || page === 1}
            onClick={() => onPageChange(page - 1)}
          >
            Previous
          </Button>
          <span className="text-sm">
            {page} / {pageCount}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={disabled || page === pageCount}
            onClick={() => onPageChange(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </nav>
  );
}

function matchesPerson(person: DirectoryPerson, search: string) {
  return `${person.fullName} ${person.username}`.toLowerCase().includes(search);
}

function ProfileLink({
  person,
  returnTo,
}: {
  person: DirectoryPerson;
  returnTo: string;
}) {
  return (
    <Link
      to={`/users/${person.userId}?returnTo=${encodeURIComponent(returnTo)}`}
      className="flex min-w-0 items-center gap-3 hover:underline"
    >
      <UserAvatar
        username={person.username}
        avatarUrl={person.avatarUrl}
        size="h-9 w-9"
      />
      <div className="min-w-0 break-words">
        <p className="font-medium">{person.fullName}</p>
        <p className="text-sm text-muted-foreground">@{person.username}</p>
      </div>
    </Link>
  );
}

export default function HackathonDirectory({
  hackathonId,
  currentUserId,
}: HackathonDirectoryProps) {
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const tab = params.get("directory") === "teams" ? "teams" : "participants";
  const [search, setSearch] = useState("");
  const [requestedPage, setRequestedPage] = useState(1);
  const [teamFilter, setTeamFilter] = useState<"all" | "with" | "without">(
    "all",
  );
  const [editingId, setEditingId] = useState<number | null>(null);
  const returnTo = `/hackathons/${hackathonId}?directory=${tab}`;
  const directoryQuery = useQuery({
    queryKey: ["hackathon-directory", hackathonId],
    queryFn: () => getHackathonDirectory(hackathonId),
    retry: shouldRetryQuery,
    refetchInterval: 4000,
  });
  const data = directoryQuery.data;
  const registration = data?.phase === HackathonPhaseName.REGISTRATION;
  const inProgress = data?.phase === HackathonPhaseName.IN_PROGRESS;
  const me = data?.people.find((person) => person.userId === currentUserId);
  const canRequest =
    registration && me?.role === HackathonRoleName.PARTICIPANT && !me.team;
  const requestsQuery = useQuery({
    queryKey: ["my-join-requests", hackathonId],
    queryFn: () => getMyJoinRequests(hackathonId),
    enabled: Boolean(canRequest && tab === "teams"),
    retry: shouldRetryQuery,
    refetchInterval: 4000,
  });
  const mutation = useMutation({
    mutationFn: async (action: DirectoryAction): Promise<void> => {
      switch (action.type) {
        case "participant":
          await removeHackathonParticipant(hackathonId, action.userId);
          break;
        case "member":
          await removeMember(action.teamId, action.userId);
          break;
        case "delete":
          await deleteTeam(action.teamId);
          break;
        case "edit":
          await updateTeam(action.teamId, action.values);
          break;
        case "join":
          await requestToJoin(action.teamId);
          break;
        case "cancel":
          await cancelJoinRequest(action.requestId);
          break;
      }
    },
    onSuccess: async (_, action) => {
      if (action.type === "edit") setEditingId(null);
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["hackathon-directory", hackathonId],
        }),
        queryClient.invalidateQueries({ queryKey: ["teams", hackathonId] }),
        queryClient.invalidateQueries({ queryKey: ["my-team", hackathonId] }),
        queryClient.invalidateQueries({
          queryKey: ["registration", hackathonId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["my-join-requests", hackathonId],
        }),
        queryClient.invalidateQueries({ queryKey: ["join-requests"] }),
        queryClient.invalidateQueries({ queryKey: ["team-submission"] }),
      ]);
    },
  });
  const busy = mutation.isPending;
  const term = search.trim().toLowerCase();
  const participants =
    data?.people.filter((p) => p.role === HackathonRoleName.PARTICIPANT) ?? [];
  const staff =
    data?.people.filter((p) => p.role !== HackathonRoleName.PARTICIPANT) ?? [];
  const filteredParticipants = participants.filter(
    (p) =>
      matchesPerson(p, term) &&
      (teamFilter === "all" || (teamFilter === "with" ? !!p.team : !p.team)),
  );
  const filteredTeams =
    data?.teams.filter(
      (team) =>
        `${team.name} ${team.description ?? ""}`.toLowerCase().includes(term) ||
        team.members.some((person) => matchesPerson(person, term)),
    ) ?? [];

  const pageSize =
    tab === "participants" ? PARTICIPANTS_PER_PAGE : TEAMS_PER_PAGE;
  const total =
    tab === "participants" ? filteredParticipants.length : filteredTeams.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  // Clamp the page after deletions or a background refresh shrinks the list.
  const page = Math.min(requestedPage, pageCount);
  const offset = (page - 1) * pageSize;
  const visibleParticipants = filteredParticipants.slice(
    offset,
    offset + pageSize,
  );
  const visibleTeams = filteredTeams.slice(offset, offset + pageSize);

  return (
    <section
      className="space-y-4 rounded-xl border p-4 sm:p-6"
      aria-label="Hackathon directory"
    >
      <h2 className="text-lg font-semibold">
        {tab === "participants"
          ? `Participants (${participants.length})`
          : `Teams (${data?.teams.length ?? 0})`}
      </h2>
      {directoryQuery.isPending && <p role="status">Loading directory...</p>}
      {directoryQuery.isError && (
        <div className="space-y-2">
          <p role="alert" className="text-sm text-destructive">
            Unable to load the directory.
          </p>
          <Button
            variant="outline"
            onClick={() => void directoryQuery.refetch()}
          >
            Retry
          </Button>
        </div>
      )}
      {mutation.isError && (
        <p role="alert" className="text-sm text-destructive">
          {isAxiosError(mutation.error)
            ? String(mutation.error.response?.data?.message ?? "Action failed")
            : "Action failed"}
        </p>
      )}
      {directoryQuery.isSuccess && data && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setRequestedPage(1);
              }}
              placeholder={
                tab === "teams"
                  ? "Search teams or members..."
                  : "Search name or username..."
              }
              aria-label="Search directory"
              className="max-w-sm"
            />
            {tab === "participants" && (
              <select
                value={teamFilter}
                onChange={(event) => {
                  const value = event.target.value;
                  if (
                    value === "all" ||
                    value === "with" ||
                    value === "without"
                  ) {
                    setTeamFilter(value);
                    setRequestedPage(1);
                  }
                }}
                aria-label="Filter by team membership"
                className="h-9 rounded-md border bg-background px-3 text-sm"
              >
                <option value="all">All participants</option>
                <option value="with">In a team</option>
                <option value="without">Without a team</option>
              </select>
            )}
          </div>
          {tab === "participants" ? (
            <>
              {filteredParticipants.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No matching participants.
                </p>
              )}
              <ul className="divide-y">
                {visibleParticipants.map((person) => (
                  <li
                    key={person.userId}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <ProfileLink person={person} returnTo={returnTo} />
                      <p className="text-sm text-muted-foreground">
                        {person.team?.name ?? "No team"}
                      </p>
                    </div>
                    {data.canManage && registration && (
                      <ConfirmButton
                        label="Remove participant"
                        title={`Remove ${person.fullName} from hackathon?`}
                        description="Their event registration, team membership and pending join requests will be removed. Their account remains intact."
                        confirmLabel="Remove"
                        isPending={busy}
                        destructive
                        size="sm"
                        onConfirm={() =>
                          mutation.mutate({
                            type: "participant",
                            userId: person.userId,
                          })
                        }
                      />
                    )}
                  </li>
                ))}
              </ul>
              <DirectoryPagination
                page={page}
                pageSize={pageSize}
                total={total}
                disabled={busy}
                onPageChange={(next) => {
                  setRequestedPage(next);
                  setEditingId(null);
                }}
              />
              {staff.some((person) => matchesPerson(person, term)) && (
                <div className="space-y-2 border-t pt-4">
                  <h3 className="font-semibold">Organisers and judges</h3>
                  <ul className="divide-y">
                    {staff
                      .filter((person) => matchesPerson(person, term))
                      .map((person) => (
                        <li
                          key={person.userId}
                          className="flex flex-wrap items-center justify-between gap-2 py-2"
                        >
                          <ProfileLink person={person} returnTo={returnTo} />
                          <span className="text-sm text-muted-foreground">
                            {roleLabels[person.role]}
                          </span>
                        </li>
                      ))}
                  </ul>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              {canRequest && requestsQuery.isError && (
                <p role="alert" className="text-sm text-destructive">
                  Unable to load pending requests.{" "}
                  <button
                    type="button"
                    className="underline"
                    onClick={() => void requestsQuery.refetch()}
                  >
                    Retry
                  </button>
                </p>
              )}
              {filteredTeams.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No matching teams.
                </p>
              )}
              {visibleTeams.map((team) => {
                const eligible =
                  team.memberCount >= team.minMembers &&
                  team.memberCount <= team.maxMembers;
                const pending = requestsQuery.data?.find(
                  (request) => request.teamId === team.id,
                );
                const canRemoveMember =
                  data.canManage &&
                  (registration || inProgress) &&
                  team.isSubmitted === false &&
                  (registration || team.memberCount > 1);
                return (
                  <article
                    key={team.id}
                    className="space-y-3 rounded-lg border p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <h3 className="break-words font-semibold">
                          {team.name}
                        </h3>
                        <p className="text-sm text-muted-foreground">
                          {team.memberCount}/{team.maxMembers} members ·{" "}
                          {eligible
                            ? "Eligible size"
                            : `Requires ${team.minMembers}–${team.maxMembers} members`}
                        </p>
                        {team.isSubmitted !== null && (
                          <p className="text-sm text-muted-foreground">
                            {team.isSubmitted ? "Submitted" : "Not submitted"}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {canRequest &&
                          requestsQuery.isSuccess &&
                          (pending ? (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() =>
                                mutation.mutate({
                                  type: "cancel",
                                  requestId: pending.id,
                                })
                              }
                            >
                              Cancel request
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={
                                busy || team.memberCount >= team.maxMembers
                              }
                              onClick={() =>
                                mutation.mutate({
                                  type: "join",
                                  teamId: team.id,
                                })
                              }
                            >
                              Request to join
                            </Button>
                          ))}
                        {data.canManage && (registration || inProgress) && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => setEditingId(team.id)}
                          >
                            Edit
                          </Button>
                        )}
                        {data.canManage && registration && (
                          <ConfirmButton
                            label="Delete team"
                            title={`Delete ${team.name}?`}
                            description="Its members will remain registered but will lose their team and team chat."
                            confirmLabel="Delete"
                            destructive
                            size="sm"
                            isPending={busy}
                            onConfirm={() =>
                              mutation.mutate({
                                type: "delete",
                                teamId: team.id,
                              })
                            }
                          />
                        )}
                      </div>
                    </div>
                    <p className="whitespace-pre-wrap break-words text-sm">
                      {team.description || "No description provided."}
                    </p>
                    {editingId === team.id &&
                      data.canManage &&
                      (registration || inProgress) && (
                        <CreateTeamForm
                          key={team.id}
                          defaultValues={{
                            name: team.name,
                            description: team.description ?? "",
                          }}
                          submitLabel="Save"
                          isSubmitting={busy}
                          onCancel={() => setEditingId(null)}
                          onSubmit={(values) =>
                            mutation.mutate({
                              type: "edit",
                              teamId: team.id,
                              values: {
                                name: values.name.trim(),
                                description: values.description.trim() || null,
                              },
                            })
                          }
                        />
                      )}
                    <ul className="divide-y border-t">
                      {team.members.map((person) => (
                        <li
                          key={person.userId}
                          className="flex flex-wrap items-center justify-between gap-2 py-2"
                        >
                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                            <ProfileLink person={person} returnTo={returnTo} />
                            {person.userId === team.leaderId && (
                              <span className="rounded-full bg-muted px-2 py-1 text-xs">
                                Leader
                              </span>
                            )}
                          </div>
                          {canRemoveMember &&
                            person.userId !== currentUserId && (
                              <ConfirmButton
                                label="Remove member"
                                title={`Remove ${person.fullName} from ${team.name}?`}
                                description="They remain registered in the hackathon but lose access to this team's chat. The next oldest member becomes leader if needed."
                                confirmLabel="Remove"
                                destructive
                                size="sm"
                                isPending={busy}
                                onConfirm={() =>
                                  mutation.mutate({
                                    type: "member",
                                    teamId: team.id,
                                    userId: person.userId,
                                  })
                                }
                              />
                            )}
                        </li>
                      ))}
                    </ul>
                    {team.members.length === 0 && (
                      <p className="text-sm text-muted-foreground">
                        No active members.
                      </p>
                    )}
                  </article>
                );
              })}
              <DirectoryPagination
                page={page}
                pageSize={pageSize}
                total={total}
                disabled={busy}
                onPageChange={(next) => {
                  setRequestedPage(next);
                  setEditingId(null);
                }}
              />
            </div>
          )}
        </>
      )}
    </section>
  );
}
