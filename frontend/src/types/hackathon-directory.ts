import type { HackathonPhaseName, HackathonRoleName } from "./hackathon";

export type DirectoryPerson = {
  userId: number;
  username: string;
  fullName: string;
  avatarUrl: string | null;
  role: HackathonRoleName;
  team: { id: number; name: string } | null;
};

export type DirectoryTeam = {
  id: number;
  name: string;
  description: string | null;
  memberCount: number;
  minMembers: number;
  maxMembers: number;
  leaderId: number | null;
  members: DirectoryPerson[];
  isSubmitted: boolean | null;
};

export type HackathonDirectoryResponse = {
  canManage: boolean;
  phase: HackathonPhaseName | null;
  people: DirectoryPerson[];
  teams: DirectoryTeam[];
};

export type HackathonDirectoryProps = {
  hackathonId: number;
  currentUserId: number | undefined;
};
