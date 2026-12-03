import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { Button } from "@/components/ui/button";
import UserSearch from "@/components/friends/UserSearch";
// import { socket } from "@/api/socket";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { getPublicProfile } from "@/api/users";

import PresenceIndicator from "@/components/profile/PresenceIndicator";
import type { PresenceStatus } from "@/components/profile/PresenceIndicator";

import {
  getFriends,
  getIncomingRequests,
  getOutgoingRequests,
  acceptFriendRequest,
  rejectFriendRequest,
  cancelFriendRequest,
  removeFriend,
} from "@/api/friendships";
// import { Friend } from "@/types/friends";
import Chat from "@/components/Chat/Chat";
import { getOrCreatePrivateChat } from "@/api/chat";
import { MessageCircle } from "lucide-react";
import { getMe } from "@/api/auth";
import { shouldRetryQuery } from "@/lib/query-retry";
import { useSearchParams } from "react-router-dom";

import { Link } from "react-router-dom";

type Tab = "friends" | "incoming" | "outgoing" | "search";
type Action = "accept" | "reject" | "cancel" | "remove";

function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError<{ message?: string | string[] }>(error)) {
    const message = error.response?.data?.message;

    if (Array.isArray(message)) return message.join(". ");
    if (message) return message;
  }

  return fallback;
}

function FriendIdentity({ id, username }: { id: number; username: string }) {
  const profileQuery = useQuery({
    queryKey: ["users", "public", id],
    queryFn: () => getPublicProfile(id),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  return (
    <Link
      to={`/users/${id}`}
      className="flex min-w-0 items-center gap-3 hover:opacity-80"
    >
      <UserAvatar
        username={username}
        avatarUrl={profileQuery.data?.avatarUrl ?? null}
        size="h-11 w-11"
      />

      <div className="min-w-0">
        <p className="truncate font-medium">@{username}</p>

        <p className="text-xs text-muted-foreground">View profile</p>
      </div>
    </Link>
  );
}

export default function Friends({
  isConnected,
  connectionError,
}: {
  isConnected: boolean;
  connectionError: string | null;
}) {
  const [activeTab, setActiveTab] = useState<Tab>("friends");
  const [searchParams, setSearchParams] = useSearchParams();
  const [isChatOpen, setIsChatOpen] = useState(
    Number(searchParams.get("chatRoomId")) > 0,
  );
  const chatRoomId = Number(searchParams.get("chatRoomId")) || 0;
  const chatTitle = searchParams.get("chatTitle") ?? "Chat";

  const queryClient = useQueryClient();
  // useEffect(() => {
  //   if (!socket) return;
  //   function handleUserOnline(data: { userId: number }) {
  //     queryClient.setQueryData<Friend[]>(["friends", "list"], (oldData) =>
  //       oldData?.map((item) =>
  //         item.user.id === data.userId ? { ...item, isOnline: true } : item,
  //       ),
  //     );
  //   }

  //   function handleUserOffline(data: { userId: number }) {
  //     queryClient.setQueryData<Friend[]>(["friends", "list"], (oldData) =>
  //       oldData?.map((item) =>
  //         item.user.id === data.userId ? { ...item, isOnline: false } : item,
  //       ),
  //     );
  //   }
  //   socket.on("user-online", handleUserOnline);
  //   socket.on("user-offline", handleUserOffline);

  //   return () => {
  //     socket.off("user-online", handleUserOnline);
  //     socket.off("user-offline", handleUserOffline);
  //   };
  // }, [queryClient]);

  const { data: currentUser } = useQuery({
    queryKey: ["me"],
    queryFn: getMe,
    retry: shouldRetryQuery,
  });

  const friendsQuery = useQuery({
    queryKey: ["friends", "list"],
    queryFn: getFriends,
    refetchInterval: 4000,
  });

  const incomingQuery = useQuery({
    queryKey: ["friends", "incoming"],
    queryFn: getIncomingRequests,
    refetchInterval: 4000,
  });

  const outgoingQuery = useQuery({
    queryKey: ["friends", "outgoing"],
    queryFn: getOutgoingRequests,
    refetchInterval: 4000,
  });

  const actionMutation = useMutation({
    mutationFn: async ({
      action,
      friendshipId,
    }: {
      action: Action;
      friendshipId: number;
    }) => {
      switch (action) {
        case "accept":
          return acceptFriendRequest(friendshipId);

        case "reject":
          return rejectFriendRequest(friendshipId);

        case "cancel":
          return cancelFriendRequest(friendshipId);

        case "remove":
          return removeFriend(friendshipId);
      }
    },

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["friends"],
      });
    },
  });

  const privateChatMutation = useMutation({
    mutationFn: getOrCreatePrivateChat,
    onSuccess: (data, userId) => {
      const friend = friendsQuery.data?.find((item) => item.user.id === userId);

      const username = friend?.user.username ?? "Chat";

      setSearchParams({
        chatRoomId: String(data.chatRoomId),
        chatTitle: username,
      });
      setIsChatOpen(true);
    },
  });

  const activeQuery =
    activeTab === "friends"
      ? friendsQuery
      : activeTab === "incoming"
        ? incomingQuery
        : outgoingQuery;

  const users = activeQuery.data ?? [];

  function handleAction(action: Action, friendshipId: number) {
    actionMutation.reset();
    actionMutation.mutate({ action, friendshipId });
  }

  if (isChatOpen && chatRoomId !== 0 && currentUser) {
    return (
      <section className="w-full max-w-4xl px-4 py-8 flex flex-col items-center">
        <Button
          variant="outline"
          onClick={() => {
            setSearchParams({});
          }}
          className="mb-4"
        >
          ← Back to friends
        </Button>

        <Chat
          chatRoomId={chatRoomId}
          currentUserId={currentUser?.id}
          title={chatTitle}
          isConnected={isConnected}
          connectionError={connectionError}
        />
      </section>
    );
  }
  return (
    <div className="mx-auto max-w-3xl p-6">
      <h1 className="mb-6 text-3xl font-bold">My Friends</h1>

      {/* Navigation */}
      <div
        role="tablist"
        aria-label="Friendship sections"
        className="mb-6 flex flex-wrap gap-2 border-b pb-4"
      >
        <Button
          type="button"
          role="tab"
          aria-selected={activeTab === "friends"}
          variant={activeTab === "friends" ? "default" : "outline"}
          onClick={() => setActiveTab("friends")}
        >
          Friends ({friendsQuery.data?.length ?? "..."})
        </Button>

        <Button
          type="button"
          role="tab"
          aria-selected={activeTab === "incoming"}
          variant={activeTab === "incoming" ? "default" : "outline"}
          onClick={() => setActiveTab("incoming")}
        >
          Incoming ({incomingQuery.data?.length ?? "..."})
        </Button>

        <Button
          type="button"
          role="tab"
          aria-selected={activeTab === "outgoing"}
          variant={activeTab === "outgoing" ? "default" : "outline"}
          onClick={() => setActiveTab("outgoing")}
        >
          Outgoing ({outgoingQuery.data?.length ?? "..."})
        </Button>

        <Button
          type="button"
          role="tab"
          aria-selected={activeTab === "search"}
          variant={activeTab === "search" ? "default" : "outline"}
          onClick={() => setActiveTab("search")}
        >
          Find People
        </Button>
      </div>

      {/* Find People tab */}
      {activeTab === "search" ? (
        <UserSearch />
      ) : (
        /* Friendship tabs */
        <section className="space-y-4">
          <h2 className="text-xl font-semibold">
            {activeTab === "friends"
              ? "Your Friends"
              : activeTab === "incoming"
                ? "Incoming Requests"
                : "Outgoing Requests"}
          </h2>

          {activeQuery.isPending && (
            <p role="status" className="text-muted-foreground">
              Loading...
            </p>
          )}

          {activeQuery.isError && (
            <div className="space-y-2">
              <p role="alert" className="text-destructive">
                Could not load friendship data.
              </p>

              <Button
                type="button"
                variant="outline"
                onClick={() => void activeQuery.refetch()}
              >
                Retry
              </Button>
            </div>
          )}

          {actionMutation.isError && (
            <p role="alert" className="text-sm text-destructive">
              {getErrorMessage(
                actionMutation.error,
                "Action failed. Please try again.",
              )}
            </p>
          )}

          {privateChatMutation.isError && (
            <p role="alert" className="mb-4 text-sm text-destructive">
              {getErrorMessage(
                privateChatMutation.error,
                "Unable to open conversation. Please try again.",
              )}
            </p>
          )}

          {activeQuery.isSuccess && users.length === 0 && (
            <p className="py-8 text-center text-muted-foreground">
              {activeTab === "friends"
                ? "You haven't added any friends yet."
                : activeTab === "incoming"
                  ? "No incoming friend requests."
                  : "No outgoing friend requests."}
            </p>
          )}

          {activeQuery.isSuccess && users.length > 0 && (
            <div className="space-y-3">
              {users.map((item) => {
                const friendshipId =
                  "friendshipId" in item ? item.friendshipId : item.id;

                const status: PresenceStatus =
                  !isConnected ||
                  !("isOnline" in item) ||
                  typeof item.isOnline !== "boolean"
                    ? "unknown"
                    : item.isOnline
                      ? "online"
                      : "offline";

                return (
                  <div
                    key={friendshipId}
                    className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    {/* User information */}
                    <div className="min-w-0 space-y-1">
                      <FriendIdentity
                        id={item.user.id}
                        username={item.user.username}
                      />

                      {activeTab === "friends" && (
                        <PresenceIndicator status={status} />
                      )}
                    </div>

                    {/* Friendship actions */}
                    {activeTab === "friends" && (
                      <div className="flex items-center gap-3">
                        <MessageCircle
                          className={`cursor-pointer ${
                            privateChatMutation.isPending
                              ? "pointer-events-none opacity-50"
                              : ""
                          }`}
                          onClick={() => {
                            if (privateChatMutation.isPending) return;

                            privateChatMutation.mutate(item.user.id);
                          }}
                        />
                        <Button
                          type="button"
                          variant="destructive"
                          disabled={actionMutation.isPending}
                          onClick={() => handleAction("remove", friendshipId)}
                        >
                          Remove
                        </Button>
                      </div>
                    )}

                    {activeTab === "incoming" && (
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          disabled={actionMutation.isPending}
                          onClick={() => handleAction("accept", friendshipId)}
                        >
                          Accept
                        </Button>

                        <Button
                          type="button"
                          variant="outline"
                          disabled={actionMutation.isPending}
                          onClick={() => handleAction("reject", friendshipId)}
                        >
                          Reject
                        </Button>
                      </div>
                    )}

                    {activeTab === "outgoing" && (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={actionMutation.isPending}
                        onClick={() => handleAction("cancel", friendshipId)}
                      >
                        Cancel
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}