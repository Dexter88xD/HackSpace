export interface FriendUser {
  id: number;
  username: string;
}

export interface Friend {
  friendshipId: number;
  user: FriendUser;
  friendsSince: string | null;
  isOnline: boolean;
}

export interface FriendRequest {
  id: number;
  user: FriendUser;
  createdAt: string;
}

type FriendshipStatus = "none" | "outgoing" | "incoming" | "accepted";

export interface RelationshipStatus {
  status: FriendshipStatus;
  friendshipId: number | null;
}

export interface SendFriendRequestResponse {
  id: number;
  requesterId: number;
  addresseeId: number;
  status: "PENDING";
  createdAt: string;
}

export type FriendshipButtonProps = {
  userId: number;
  isOwnProfile?: boolean;
};

export type FriendshipAction =
  | "send"
  | "accept"
  | "reject"
  | "cancel"
  | "remove";

export type ExistingFriendshipAction = Exclude<FriendshipAction, "send">;

export type FriendshipTab = "friends" | "incoming" | "outgoing" | "search";
