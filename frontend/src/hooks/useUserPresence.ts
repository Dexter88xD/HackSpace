import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { socket } from "@/api/socket";
import { getFriends } from "@/api/friendships";
import type { Friend } from "@/types/friends";

export type PresenceStatus = "online" | "offline" | "unknown";

export function useUserPresence(
  userId: number,
  enabled = true,
): PresenceStatus {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(socket.connected);

  const friendsQuery = useQuery({
    queryKey: ["friends", "list"],
    queryFn: getFriends,
    enabled,
    retry: false,
  });

  useEffect(() => {
    if (!enabled) return;

    function handleConnect() {
      setConnected(true);

      void queryClient.invalidateQueries({
        queryKey: ["friends", "list"],
      });
    }

    function handleDisconnect() {
      setConnected(false);
    }

    function updatePresence(userId: number, isOnline: boolean) {
      queryClient.setQueryData<Friend[]>(["friends", "list"], (friends) =>
        friends?.map((friend) =>
          friend.user.id === userId ? { ...friend, isOnline } : friend,
        ),
      );
    }

    function handleOnline(data: { userId: number }) {
      updatePresence(data.userId, true);
    }

    function handleOffline(data: { userId: number }) {
      updatePresence(data.userId, false);
    }

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("user-online", handleOnline);
    socket.on("user-offline", handleOffline);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("user-online", handleOnline);
      socket.off("user-offline", handleOffline);
    };
  }, [enabled, queryClient]);

  if (!enabled || !connected || !friendsQuery.isSuccess) {
    return "unknown";
  }

  const friend = friendsQuery.data.find((item) => item.user.id === userId);

  if (!friend) return "unknown";

  return friend.isOnline === true ? "online" : "offline";
}
