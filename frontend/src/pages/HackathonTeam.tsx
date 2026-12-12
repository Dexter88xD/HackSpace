import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import {
  acceptJoinRequest,
  cancelJoinRequest,
  createTeam,
  deleteTeam,
  getJoinRequests,
  getMyJoinRequests,
  getMyTeam,
  getTeams,
  leaveTeam,
  rejectJoinRequest,
  removeMember,
  requestToJoin,
  updateTeam,
} from "@/api/team";
import { getMe } from "@/api/auth";
import CreateTeamForm from "@/components/team/CreateTeamForm";
import ConfirmButton from "@/components/team/ConfirmButton";
import JoinRequestList from "@/components/team/JoinRequestList";
import { TeamSubmissionCard } from "@/components/team/TeamSubmissionCard";
import TeamDetails from "@/components/team/TeamDetails";
import TeamList from "@/components/team/TeamList";
import HackathonDetailsState from "@/components/hackathon/HackathonDetailsState";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { parseHackathonId } from "@/lib/hackathon-id";
import { shouldRetryQuery } from "@/lib/query-retry";
import type { TeamFormValues } from "@/schemas/team.schema";
import type { Team } from "@/types/team";
import Chat from "@/components/Chat/Chat";
import { Info, MessageCircle } from "lucide-react";
import {
  getHackathonCurrentPhase,
  getHackathonMembership,
} from "@/api/hackathon";
import { getSubmission } from "@/api/team-submission";
import { HackathonPhaseName, HackathonRoleName } from "@/types/hackathon";
import { useCurrentTime } from "@/hooks/use-current-time";

function errorMessage(error: unknown, fallback: string) {
  return isAxiosError(error)
    ? (error.response?.data?.message?.toString() ?? fallback)
    : fallback;
}

function toPayload(values: TeamFormValues) {
  return {
    name: values.name,
    description: values.description.trim() || null,
  };
}

export default function HackathonTeam({
  isConnected,
  connectionError,
}: {
  isConnected: boolean;
  connectionError: string | null;
}) {
  const { id } = useParams<{ id: string }>();
  const hackathonId = parseHackathonId(id);
  const queryClient = useQueryClient();
  const [isEditing, setIsEditing] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const isChatOpen = Number(searchParams.get("chatRoomId")) > 0;

  const { data: currentUser } = useQuery({
    queryKey: ["me"],
    queryFn: getMe,
    retry: shouldRetryQuery,
  });
  const membershipQuery = useQuery({
    queryKey: ["registration", hackathonId],
    queryFn: () => {
      if (hackathonId === null) throw new Error("Invalid hackathon ID");
      return getHackathonMembership(hackathonId);
    },
    enabled: hackathonId !== null,
    retry: shouldRetryQuery,
    refetchInterval: 4000,
  });
  const isParticipant =
    membershipQuery.data?.role === HackathonRoleName.PARTICIPANT;
  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ["my-team", hackathonId],
    queryFn: () => {
      if (hackathonId === null) {
        throw new Error("Invalid hackathon ID");
      }

      return getMyTeam(hackathonId);
    },
    enabled: hackathonId !== null && isParticipant,
    retry: shouldRetryQuery,
    // Check again every 4 seconds, so members, joins and leaves show up
    // without reloading the page.
    refetchInterval: 4000,
  });
  const team = isParticipant ? (data?.team ?? null) : null;
  const isLeader = team !== null && team.leaderId === currentUser?.id;
  const phaseQuery = useQuery({
    queryKey: ["hackathon-current-phase", hackathonId],
    queryFn: () => {
      if (hackathonId === null) {
        throw new Error("Invalid hackathon ID");
      }

      return getHackathonCurrentPhase(hackathonId);
    },
    enabled: hackathonId !== null,
    retry: shouldRetryQuery,
    refetchInterval: 4000,
  });

  const submissionQuery = useQuery({
    queryKey: ["team-submission", team?.id],
    queryFn: ({ signal }) => {
      if (team === null) {
        throw new Error("No team");
      }

      return getSubmission(team.id, signal);
    },
    enabled: team !== null,
    retry: shouldRetryQuery,
    refetchInterval: 4000,
  });

  const currentPhase = phaseQuery.data;

  const now = useCurrentTime();

  const isRegistration =
    phaseQuery.isSuccess &&
    currentPhase?.phaseName === HackathonPhaseName.REGISTRATION &&
    now >= new Date(currentPhase.startAt).getTime() &&
    now < new Date(currentPhase.endAt).getTime();

  const isInProgress =
    phaseQuery.isSuccess &&
    currentPhase?.phaseName === HackathonPhaseName.IN_PROGRESS &&
    now >= new Date(currentPhase.startAt).getTime() &&
    now < new Date(currentPhase.endAt).getTime();

  const canEditTeam = isRegistration || isInProgress;

  const canChangeMembership =
    (isRegistration || isInProgress) &&
    submissionQuery.isSuccess &&
    !submissionQuery.data?.isSubmitted;

  const canLeaveTeam =
    canChangeMembership && !(isInProgress && team?.members.length === 1);

  const { data: teams } = useQuery({
    queryKey: ["teams", hackathonId],
    queryFn: () => {
      if (hackathonId === null) {
        throw new Error("Invalid hackathon ID");
      }

      return getTeams(hackathonId);
    },
    enabled: hackathonId !== null && isParticipant && data?.team === null,
    retry: shouldRetryQuery,
    refetchInterval: 4000,
  });

  const { data: myRequests } = useQuery({
    queryKey: ["my-join-requests", hackathonId],
    queryFn: () => {
      if (hackathonId === null) {
        throw new Error("Invalid hackathon ID");
      }

      return getMyJoinRequests(hackathonId);
    },
    enabled: hackathonId !== null && isParticipant && data?.team === null,
    retry: shouldRetryQuery,
    refetchInterval: 4000,
  });

  const {
    data: joinRequests,
    isPending: isLoadingRequests,
    isError: isRequestsError,
  } = useQuery({
    queryKey: ["join-requests", team?.id],
    queryFn: () => {
      if (team === null) {
        throw new Error("No team");
      }

      return getJoinRequests(team.id);
    },
    enabled: isLeader,
    retry: shouldRetryQuery,
    refetchInterval: 4000,
  });

  // Saves the team returned by the backend and refreshes the lists.
  const showTeam = (newTeam: Team | null) => {
    queryClient.setQueryData(["my-team", hackathonId], { team: newTeam });
    queryClient.invalidateQueries({ queryKey: ["teams", hackathonId] });
    queryClient.invalidateQueries({
      queryKey: ["hackathon-directory", hackathonId],
    });
  };

  const requestMutation = useMutation({
    mutationFn: requestToJoin,
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: ["my-join-requests", hackathonId],
      }),
  });

  const cancelMutation = useMutation({
    mutationFn: cancelJoinRequest,
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: ["my-join-requests", hackathonId],
      }),
  });

  const acceptMutation = useMutation({
    mutationFn: acceptJoinRequest,
    onSuccess: (newTeam) => showTeam(newTeam),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: ["join-requests", team?.id] }),
  });

  const rejectMutation = useMutation({
    mutationFn: rejectJoinRequest,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: ["join-requests", team?.id] }),
  });

  const removeMutation = useMutation({
    mutationFn: ({ teamId, userId }: { teamId: number; userId: number }) =>
      removeMember(teamId, userId),
    onSuccess: (newTeam) => showTeam(newTeam),
  });

  const updateMutation = useMutation({
    mutationFn: ({
      teamId,
      values,
    }: {
      teamId: number;
      values: TeamFormValues;
    }) => updateTeam(teamId, toPayload(values)),
    onSuccess: (newTeam) => {
      showTeam(newTeam);
      setIsEditing(false);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteTeam,
    onSuccess: () => showTeam(null),
  });

  const leaveMutation = useMutation({
    mutationFn: leaveTeam,
    onSuccess: () => showTeam(null),
  });

  const mutation = useMutation({
    mutationFn: (values: TeamFormValues) => {
      if (hackathonId === null) {
        throw new Error("Invalid hackathon ID");
      }

      return createTeam(hackathonId, toPayload(values));
    },
    onSuccess: (newTeam) => showTeam(newTeam),
  });

  if (hackathonId === null) {
    return <HackathonDetailsState variant="invalid" />;
  }

  if (membershipQuery.isError) {
    if (
      isAxiosError(membershipQuery.error) &&
      membershipQuery.error.response?.status === 404
    ) {
      return <HackathonDetailsState variant="not-found" />;
    }
    return (
      <HackathonDetailsState
        variant="error"
        onRetry={() => void membershipQuery.refetch()}
      />
    );
  }

  if (membershipQuery.isSuccess && !isParticipant) {
    return (
      <section className="mx-auto max-w-4xl space-y-4 px-4 py-8">
        <h1 className="text-xl font-semibold">
          Participant registration required
        </h1>
        <p className="text-sm text-muted-foreground">
          Register for this hackathon to join or create a team.
        </p>
        <Link className="underline" to={`/hackathons/${hackathonId}`}>
          Back to hackathon
        </Link>
      </section>
    );
  }

  if (membershipQuery.isPending || isPending) {
    return (
      <section
        role="status"
        aria-live="polite"
        className="flex min-h-[60vh] flex-col items-center justify-center gap-4"
      >
        <Spinner />
        <p className="text-sm text-muted-foreground">Loading your team...</p>
      </section>
    );
  }

  if (isError) {
    if (isAxiosError(error) && error.response?.status === 404) {
      return <HackathonDetailsState variant="not-found" />;
    }

    return (
      <HackathonDetailsState variant="error" onRetry={() => void refetch()} />
    );
  }

  // The error of the action that failed, shown once at the top of the page.
  const failedAction = [
    mutation,
    requestMutation,
    cancelMutation,
    acceptMutation,
    rejectMutation,
    removeMutation,
    updateMutation,
    deleteMutation,
    leaveMutation,
  ].find((action) => action.isError);

  if (isChatOpen && team && currentUser) {
    return (
      <section className="mx-auto w-full max-w-4xl px-4 py-8 flex flex-col items-center">
        <Button
          variant="outline"
          onClick={() => {
            setSearchParams({});
          }}
          className="mb-4"
        >
          ← Back to team
        </Button>

        <Chat
          chatRoomId={team.chatRoom.id}
          currentUserId={currentUser.id}
          title="Team Chat"
          isConnected={isConnected}
          connectionError={connectionError}
        />
      </section>
    );
  }
  return (
    <section className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8">
      <Link
        to={`/hackathons/${hackathonId}`}
        className="text-sm text-muted-foreground hover:underline"
      >
        ← Back to hackathon
      </Link>
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">
          {team
            ? "Your team"
            : isRegistration
              ? "Join or create a team"
              : "Teams"}
        </h1>
        {team && (
          <MessageCircle
            className="cursor-pointer"
            onClick={() => {
              setSearchParams({ chatRoomId: String(team.chatRoom.id) });
            }}
          />
        )}
      </div>
      {failedAction && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(failedAction.error, "Something went wrong.")}
        </p>
      )}

      {team ? (
        <>
          {isEditing && isLeader && canEditTeam ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-xl font-semibold">
                  Edit team
                </CardTitle>
              </CardHeader>

              <CardContent>
                <CreateTeamForm
                  defaultValues={{
                    name: team.name,
                    description: team.description ?? "",
                  }}
                  submitLabel="Save"
                  onSubmit={(values) => {
                    if (isLeader && canEditTeam) {
                      updateMutation.mutate({ teamId: team.id, values });
                    }
                  }}
                  onCancel={() => setIsEditing(false)}
                  isSubmitting={updateMutation.isPending}
                />
              </CardContent>
            </Card>
          ) : (
            <TeamDetails
              team={team}
              onRemove={
                isLeader
                  ? (userId) =>
                      removeMutation.mutate({ teamId: team.id, userId })
                  : undefined
              }
              isRemoving={removeMutation.isPending}
              canRemoveMember={canChangeMembership}
              actions={
                <div className="flex max-w-sm flex-col items-end gap-2">
                  <div className="flex flex-wrap justify-end gap-2">
                    {isLeader && canEditTeam && (
                      <Button
                        variant="outline"
                        onClick={() => setIsEditing(true)}
                      >
                        Edit
                      </Button>
                    )}

                    {isLeader && isRegistration && (
                      <ConfirmButton
                        label="Delete"
                        title="Delete this team?"
                        description="All members will be removed. This cannot be undone."
                        confirmLabel="Delete"
                        onConfirm={() => deleteMutation.mutate(team.id)}
                        isPending={deleteMutation.isPending}
                      />
                    )}

                    {canLeaveTeam && (
                      <ConfirmButton
                        label="Leave"
                        title="Leave this team?"
                        description={
                          isLeader
                            ? "The next oldest member becomes leader. If you are the last member, the team will be deleted."
                            : "If you are the last member, the team will be deleted."
                        }
                        confirmLabel="Leave"
                        onConfirm={() => leaveMutation.mutate(team.id)}
                        isPending={leaveMutation.isPending}
                      />
                    )}
                  </div>
                </div>
              }
            />
          )}
          {isInProgress &&
            submissionQuery.isSuccess &&
            submissionQuery.data?.isSubmitted && (
              <p className="flex items-start gap-2 text-sm text-muted-foreground">
                <Info className="mt-0.5 size-4 shrink-0" />
                <span>
                  Unsubmit your project to make changes to team membership.
                </span>
              </p>
            )}
          <TeamSubmissionCard key={team.id} teamId={team.id} />

          {isLeader && (
            <Card>
              <CardHeader>
                <CardTitle className="text-xl font-semibold">
                  Join requests
                </CardTitle>
                <CardDescription>
                  Participants asking to join your team.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {isLoadingRequests ? (
                  <Spinner />
                ) : isRequestsError ? (
                  <p role="alert" className="text-destructive">
                    Failed to load join requests.
                  </p>
                ) : (
                  <JoinRequestList
                    requests={joinRequests}
                    canAccept={isRegistration}
                    onAccept={(requestId) => {
                      if (isRegistration) {
                        acceptMutation.mutate(requestId);
                      }
                    }}
                    onReject={(requestId) => rejectMutation.mutate(requestId)}
                    isBusy={
                      acceptMutation.isPending || rejectMutation.isPending
                    }
                  />
                )}
              </CardContent>
            </Card>
          )}
        </>
      ) : (
        <div
          className={`grid items-start gap-6 ${
            isRegistration ? "md:grid-cols-2" : ""
          }`}
        >
          <Card>
            <CardHeader>
              <CardTitle className="text-xl font-semibold">Teams</CardTitle>
              {isRegistration && (
                <CardDescription>
                  Ask to join a team. Its leader accepts or rejects you.
                </CardDescription>
              )}
            </CardHeader>
            <CardContent>
              <TeamList
                teams={teams ?? []}
                myRequests={myRequests ?? []}
                canRequest={isRegistration}
                onRequest={(teamId) => {
                  if (isRegistration) {
                    requestMutation.mutate(teamId);
                  }
                }}
                onCancel={(requestId) => cancelMutation.mutate(requestId)}
                isBusy={requestMutation.isPending || cancelMutation.isPending}
              />
            </CardContent>
          </Card>

          {isRegistration && (
            <Card>
              <CardHeader>
                <CardTitle className="text-xl font-semibold">
                  Create a team
                </CardTitle>

                <CardDescription>You will be its leader.</CardDescription>
              </CardHeader>

              <CardContent>
                <CreateTeamForm
                  onSubmit={(values) => {
                    if (isRegistration) {
                      mutation.mutate(values);
                    }
                  }}
                  isSubmitting={mutation.isPending}
                />
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </section>
  );
}
