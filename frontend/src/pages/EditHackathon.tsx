import { useLocation, useNavigate, useParams } from "react-router-dom";
import HackathonForm from "@/components/hackathon/HackathonForm";
import type { HackathonFormValues } from "@/schemas/hackathon.schema";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  deleteHackathon,
  getHackathonById,
  updateHackathon,
} from "@/api/hackathon-management";
import type {
  HackathonPhasePayload,
  HackathonSettingsPayload,
  UpdateHackathonPayload,
} from "@/types/hackathon-management";
import { HackathonPhaseName } from "@/types/hackathon";
import { isAxiosError } from "axios";
import { getMe } from "@/api/auth";
import HackathonDetailsState from "@/components/hackathon/HackathonDetailsState";
import { Spinner } from "@/components/ui/spinner";
import { getReturnTo } from "@/lib/navigation";
import { shouldRetryQuery } from "@/lib/query-retry";
import { parseHackathonId } from "@/lib/hackathon-id";
import { BYTES_PER_MIB } from "@/lib/file-size";
import ConfirmButton from "@/components/team/ConfirmButton";

function getErrorMessage(error: unknown, fallback: string): string {
  if (!isAxiosError(error)) return fallback;

  const message = error.response?.data?.message;

  if (Array.isArray(message)) return message.map(String).join(", ");
  if (typeof message === "string") return message;

  return fallback;
}

function EditHackathon() {
  const location = useLocation();
  const returnTo = getReturnTo(location.state?.returnTo);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { id } = useParams<{ id: string }>();
  const hackathonId = parseHackathonId(id);

  const { data: currentUser } = useQuery({
    queryKey: ["me"],
    queryFn: getMe,
    retry: false,
  });

  const currentUserId = currentUser?.id;

  const {
    data: hackathon,
    isPending,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["hackathons", hackathonId, currentUserId],
    queryFn: () => {
      if (hackathonId === null) {
        throw new Error("Invalid hackathon ID");
      }

      return getHackathonById(hackathonId);
    },
    enabled: currentUserId !== undefined && hackathonId !== null,
    retry: shouldRetryQuery,
  });

  const mutation = useMutation({
    mutationFn: (payload: UpdateHackathonPayload) => {
      if (hackathonId === null) {
        throw new Error("Invalid hackathon ID");
      }

      return updateHackathon(hackathonId, payload);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["my-hackathons"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["hackathon-count"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["hackathons"],
        }),
      ]);
      navigate(returnTo);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => {
      if (hackathonId === null) {
        throw new Error("Invalid hackathon ID");
      }

      return deleteHackathon(hackathonId);
    },
    onSuccess: async () => {
      // Leave first so this page doesn't refetch the deleted hackathon.
      navigate("/hackathons?category=ORGANIZER");
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["my-hackathons"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["hackathon-count"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["hackathons"],
        }),
      ]);
    },
  });

  const updateErrorMessage = getErrorMessage(
    mutation.error,
    "Failed to update hackathon. Please try again.",
  );

  const deleteErrorMessage = getErrorMessage(
    deleteMutation.error,
    "Failed to delete hackathon. Please try again.",
  );

  if (hackathonId === null) {
    return <HackathonDetailsState variant="invalid" />;
  }

  if (isPending) {
    return (
      <section
        role="status"
        aria-live="polite"
        className="flex min-h-[60vh] flex-col items-center justify-center gap-4"
      >
        <Spinner />
        <p className="text-sm text-muted-foreground">Loading hackathon...</p>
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

  if (!hackathon.canEdit) {
    return <HackathonDetailsState variant="forbidden" />;
  }

  function handleEdit(data: HackathonFormValues) {
    if (!hackathon) return;

    const changedPhases: HackathonPhasePayload[] = [];

    for (const phase of data.phases) {
      const existingPhase = hackathon.phases.find(
        (saved) => saved.phaseName === phase.phaseName,
      );

      if (!existingPhase) {
        throw new Error(`Saved phase ${phase.phaseName} was not found`);
      }

      const startAt = new Date(phase.startAt).toISOString();
      const endAt = new Date(phase.endAt).toISOString();
      const description = phase.description.trim() || null;

      const datesChanged =
        startAt !== new Date(existingPhase.startAt).toISOString() ||
        endAt !== new Date(existingPhase.endAt).toISOString();

      const descriptionChanged = description !== existingPhase.description;

      if (datesChanged || descriptionChanged) {
        changedPhases.push({
          phaseName: HackathonPhaseName[phase.phaseName],
          description,
          startAt,
          endAt,
        });
      }
    }

    const changedSettings: HackathonSettingsPayload = {};

    const currentSettings = hackathon.settings;

    if (data.settings.minTeamMembers !== currentSettings.minTeamMembers) {
      changedSettings.minTeamMembers = data.settings.minTeamMembers;
    }

    if (data.settings.maxTeamMembers !== currentSettings.maxTeamMembers) {
      changedSettings.maxTeamMembers = data.settings.maxTeamMembers;
    }

    if (data.settings.filesLimit !== currentSettings.filesLimit) {
      changedSettings.filesLimit = data.settings.filesLimit;
    }

    const fileMaxSizeBytes = Math.round(
      data.settings.fileMaxSize * BYTES_PER_MIB,
    );

    if (fileMaxSizeBytes !== currentSettings.fileMaxSize) {
      changedSettings.fileMaxSize = fileMaxSizeBytes;
    }

    const payload: UpdateHackathonPayload = {
      title: data.title,
      description: data.description.trim() || null,
      organizationName: data.organizationName,
      startAt: new Date(data.startAt).toISOString(),
      endAt: new Date(data.endAt).toISOString(),
    };

    if (Object.keys(changedSettings).length > 0) {
      payload.settings = changedSettings;
    }

    if (changedPhases.length > 0) {
      payload.phases = changedPhases;
    }

    mutation.mutate(payload);
  }

  return (
    <section className="mx-auto w-full max-w-3xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">Edit Hackathon</h1>

        <ConfirmButton
          label={deleteMutation.isPending ? "Deleting..." : "Delete"}
          title="Delete this hackathon?"
          description="This permanently deletes the hackathon with its phases, teams, submissions, uploaded files, scores and chats. This cannot be undone."
          confirmLabel="Delete"
          onConfirm={() => deleteMutation.mutate()}
          isPending={deleteMutation.isPending}
          disabled={mutation.isPending}
          destructive
        />
      </div>

      {mutation.isError && (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {updateErrorMessage}
        </p>
      )}

      {deleteMutation.isError && (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {deleteErrorMessage}
        </p>
      )}

      <HackathonForm
        hackathon={hackathon}
        onSubmit={handleEdit}
        isSubmitting={mutation.isPending || deleteMutation.isPending}
        cancelTo={returnTo}
      />
    </section>
  );
}

export default EditHackathon;
