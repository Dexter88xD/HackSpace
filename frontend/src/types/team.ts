import type { TeamFormValues } from "@/schemas/team.schema";
import { ReactNode } from "react";

export type TeamMember = {
  userId: number;
  username: string;
  fullName: string;
  joinedAt: string;
};

export type Team = {
  id: number;
  name: string;
  description: string | null;
  createdAt: string;
  hackathonId: number;
  minMembers: number;
  maxMembers: number;
  leaderId: number | null;
  members: TeamMember[];
  chatRoom: {
    id: number;
  };
};

export type TeamSummary = {
  id: number;
  name: string;
  description: string | null;
  memberCount: number;
  maxMembers: number;
};

export type MyTeamResponse = {
  team: Team | null;
};

export type TeamPayload = {
  name: string;
  description: string | null;
};

export type MyJoinRequest = {
  id: number;
  teamId: number;
  createdAt: string;
};

export type TeamJoinRequest = {
  id: number;
  userId: number;
  username: string;
  fullName: string;
  createdAt: string;
};

export type ConfirmButtonProps = {
  label: string;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  isPending: boolean;
  disabled?: boolean;
  size?: "default" | "sm";
  destructive?: boolean;
};

export type CreateTeamFormProps = {
  onSubmit: (data: TeamFormValues) => void;
  isSubmitting: boolean;
  defaultValues?: TeamFormValues;
  submitLabel?: string;
  onCancel?: () => void;
};

export type JoinRequestListProps = {
  requests: TeamJoinRequest[];
  onAccept: (requestId: number) => void;
  onReject: (requestId: number) => void;
  isBusy: boolean;
  canAccept: boolean;
};

export type TeamDetailsProps = {
  team: Team;
  // Buttons shown next to the team name (edit, delete, leave).
  actions: ReactNode;
  // Only passed when the current user is the leader.
  onRemove?: (userId: number) => void;
  isRemoving?: boolean;
  canRemoveMember?: boolean;
};

export type TeamListProps = {
  teams: TeamSummary[];
  myRequests: MyJoinRequest[];
  onRequest: (teamId: number) => void;
  onCancel: (requestId: number) => void;
  isBusy: boolean;
  canRequest: boolean;
};

export type Action =
  | { type: "upload"; files: File[] }
  | { type: "delete"; id: string }
  | { type: "status"; submitted: boolean };