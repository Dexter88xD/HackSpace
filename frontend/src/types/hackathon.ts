import { getMyTeam } from "@/api/team";
import { UseQueryResult } from "@tanstack/react-query";

export enum HackathonPhaseName {
  LAUNCH = "LAUNCH",
  REGISTRATION = "REGISTRATION",
  IN_PROGRESS = "IN_PROGRESS",
  EVALUATION = "EVALUATION",
  FINISHED = "FINISHED",
}

export enum HackathonRoleName {
  ORGANIZER = "ORGANIZER",
  PARTICIPANT = "PARTICIPANT",
  JURY = "JURY",
  MENTOR = "MENTOR",
}

export enum HackathonSortField {
  START_AT = "startAt",
  CREATED_AT = "createdAt",
  TITLE = "title",
}

export enum SortOrder {
  DESC = "desc",
  ASC = "asc",
}

export type HackathonFiltersType = {
  search?: string;
  phase?: HackathonPhaseName;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
  sortBy?: HackathonSortField;
  sortOrder?: SortOrder;
  upcomingOnly?: boolean;
  role?: HackathonRoleName;
};

export type Hackathon = {
  id: number;
  title: string;
  description: string | null;
  organizationName: string;
  startAt: string;
  endAt: string;
};

export type HackathonCardProps = {
  hackathon: Hackathon;
};

export type HackathonsResponse = {
  data: Hackathon[];
  total: number;
  page: number;
  limit: number;
};

export type HackathonPaginationProps = {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
};

export type HackathonMembershipResponse = {
  isRegistered: boolean;
  role: HackathonRoleName | null;
};

export type HackathonRegistrationResponse = {
  message: string;
  data: {
    hackathonId: number;
    userId: number;
    role: HackathonRoleName;
  };
};

export type HackathonUnregistrationResponse = {
  message: string;
};

export type HackathonPhaseResponse = {
  id: number;
  phaseName: HackathonPhaseName;
  description: string | null;
  startAt: string;
  endAt: string;
};

export type HackathonSettings = {
  id: number;
  minTeamMembers: number;
  maxTeamMembers: number;
  filesLimit: number;
  fileMaxSize: number;
};

export type HackathonPhaseScheduleProps = {
  phases: HackathonPhaseResponse[];
  currentPhaseName: HackathonPhaseName | null;
  now: number;
};

export type EvaluationPhaseViewProps = {
  evaluationEndAt: string;
};

export type InProgressPhaseViewProps = {
  phaseEndAt: string;
  membership: HackathonMembershipResponse | undefined;
  isMembershipPending: boolean;
  isMembershipError: boolean;
  onRetryMembership: () => void;
  teamQuery: UseQueryResult<Awaited<ReturnType<typeof getMyTeam>>, unknown>;
};

export type RegistrationPhaseViewProps = {
  hackathonId: number;
  registrationEndAt: string;
  isRegistered: boolean;
  membershipRole: HackathonRoleName | null;
  isMembershipPending: boolean;
  isMembershipError: boolean;
  isMembershipSuccess: boolean;
  canEdit: boolean;
  onRetryMembership: () => void;
};

export type LaunchPhaseViewProps = {
  registrationStartAt: string;
};
