import type { SelectedSkill } from "./skill";
import type { User } from "./user";

export interface Profile {
  id: number;
  bio: string | null;
  avatarUrl: string | null;
  avatarFileId: string | null;
  organizationName: string | null;
  major: string | null;
}

export interface ProfileInput {
  bio?: string;
  organizationName?: string;
  major?: string;
}

export type PresenceStatus = "online" | "offline" | "unknown";

export type ProfileFormProps = {
  profile?: Profile | null;
  onCancel?: () => void;
  onSuccess?: () => void;
};

export type ProfileHeaderProps = {
  user: User;
  avatarUrl?: string | null;
  avatarFileId?: string | null;
};

export type ProfileInfoProps = {
  profile: Profile;
  onEdit: () => void;
};

export type ProfileSkillsFieldProps = {
  selected: SelectedSkill[];
  onChange: (skills: SelectedSkill[]) => void;
  disabled: boolean;
  loading: boolean;
  loadError: boolean;
  onRetry: () => void;
};

export type UserAvatarProps = {
  username: string;
  avatarUrl: string | null;
  size?: string;
};
