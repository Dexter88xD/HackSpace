export type FriendshipButtonProps = {
  userId: number;
  isOwnProfile?: boolean;
};

export type Action = "send" | "accept" | "reject" | "cancel" | "remove";