import { socket } from "@/api/socket";
import type { Friend } from "@/types/friends";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

export function usePresence() {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!socket) return;
    function setPresence(userId: number, isOnline: boolean) {
      queryClient.setQueryData<Friend[]>(["friends", "list"], (old) =>
        old?.map((item) =>
          item.user.id == userId ? { ...item, isOnline } : item,
        ),
      );
    }

    function handleUserOnline(data: { userId: number }) {
      setPresence(data.userId, true);
    }

    function handleUserOffline(data: { userId: number }) {
      setPresence(data.userId, false);
    }
    socket.on("user-online", handleUserOnline);
    socket.on("user-offline", handleUserOffline);

    return () => {
      socket.off("user-online", handleUserOnline);
      socket.off("user-offline", handleUserOffline);
    };
  }, [queryClient]);
}
