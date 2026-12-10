import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { getEligibleTeams } from "@/api/jury";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { shouldRetryQuery } from "@/lib/query-retry";
import { JurySubmissionViewer } from "./JurySubmissionViewer";
import { TeamEvaluationForm } from "./TeamEvaluationForm";
import { getJuryError } from "./utils/jury-error";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { EvaluationStatus, JuryEvaluationProps } from "@/types/jury";

export function JuryEvaluation({ hackathonId, userId }: JuryEvaluationProps) {
  const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);
  const [evaluationStatus, setEvaluationStatus] = useState<EvaluationStatus>({
    isDirty: false,
    isSaving: false,
  });
  const [pendingTeamId, setPendingTeamId] = useState<number | null>(null);

  const query = useQuery({
    queryKey: ["jury-teams", userId, hackathonId],
    queryFn: () => getEligibleTeams(hackathonId),
    retry: shouldRetryQuery,
  });

  const teams = query.data ?? [];

  const selectedTeam = teams.find((team) => team.teamId === selectedTeamId);

  const completedTeams = teams.filter((team) => team.isComplete).length;

  function changeSelectedTeam(teamId: number) {
    setEvaluationStatus({
      isDirty: false,
      isSaving: false,
    });

    setSelectedTeamId((previous) => (previous === teamId ? null : teamId));
  }

  function selectTeam(teamId: number) {
    if (evaluationStatus.isSaving) {
      return;
    }

    if (evaluationStatus.isDirty) {
      setPendingTeamId(teamId);
      return;
    }

    changeSelectedTeam(teamId);
  }

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">Jury evaluation</h2>

      <Card>
        <CardHeader>
          <CardTitle>Eligible teams</CardTitle>
        </CardHeader>

        <CardContent className="space-y-4">
          {query.isPending && <p role="status">Loading eligible teams...</p>}

          {query.isError && (
            <div className="space-y-2">
              <p role="alert" className="text-sm text-destructive">
                {getJuryError(query.error)}
              </p>

              <Button variant="outline" onClick={() => void query.refetch()}>
                Retry
              </Button>
            </div>
          )}

          {query.isSuccess && (
            <>
              <p className="text-sm text-muted-foreground">
                {completedTeams}/{teams.length} teams evaluated
              </p>

              {teams.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No teams have finalised their submissions.
                </p>
              ) : (
                <ul className="divide-y rounded-md border">
                  {teams.map((team) => (
                    <li
                      key={team.teamId}
                      className="flex flex-wrap items-center justify-between gap-3 p-3"
                    >
                      <div className="min-w-0 break-words">
                        <p className="font-medium">{team.teamName}</p>

                        <p className="text-sm text-muted-foreground">
                          {team.scoredCount}/{team.totalCriteria} criteria
                          scored
                        </p>

                        <p className="text-xs text-muted-foreground">
                          {team.isComplete
                            ? "Complete"
                            : team.scoredCount > 0
                              ? "In progress"
                              : "Not started"}
                        </p>
                      </div>

                      <Button
                        size="sm"
                        variant="outline"
                        aria-expanded={selectedTeamId === team.teamId}
                        disabled={evaluationStatus.isSaving}
                        onClick={() => selectTeam(team.teamId)}
                      >
                        {selectedTeamId === team.teamId
                          ? "Close"
                          : team.isComplete
                            ? "Edit scores"
                            : team.scoredCount > 0
                              ? "Continue evaluation"
                              : "Evaluate"}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {query.isSuccess && selectedTeam && (
        <section
          key={`${userId}:${hackathonId}:${selectedTeam.teamId}`}
          className="space-y-4"
        >
          <h3 className="text-lg font-semibold">
            Evaluating {selectedTeam.teamName}
          </h3>

          <JurySubmissionViewer teamId={selectedTeam.teamId} userId={userId} />

          <TeamEvaluationForm
            hackathonId={hackathonId}
            teamId={selectedTeam.teamId}
            userId={userId}
            onStatusChange={setEvaluationStatus}
          />
        </section>
      )}

      <AlertDialog
        open={pendingTeamId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPendingTeamId(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>

            <AlertDialogDescription>
              You have unsaved evaluation changes. If you continue, these
              changes will be lost.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogCancel>Cancel</AlertDialogCancel>

          <AlertDialogAction
            render={
              <Button
                variant="destructive"
                onClick={() => {
                  if (pendingTeamId !== null) {
                    changeSelectedTeam(pendingTeamId);
                    setPendingTeamId(null);
                  }
                }}
              />
            }
          >
            Discard changes
          </AlertDialogAction>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
