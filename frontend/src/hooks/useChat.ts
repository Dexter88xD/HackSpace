import { joinChatRoom, getMessages } from "@/api/chat";
import { socket } from "@/api/socket";
import { shouldRetryQuery } from "@/lib/query-retry";
import type { LiveMessage, Message } from "@/types/message";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

export function useChat(chatRoomId: number, isConnected: boolean) {
  const queryClient = useQueryClient();
  const [joinError, setJoinError] = useState("");
  const [isJoined, setIsJoined] = useState(false);
  const {
    data: messages,
    isPending,
    isError,
    isSuccess,
  } = useQuery<Message[]>({
    queryKey: ["messages", chatRoomId],
    queryFn: () => {
      return getMessages(chatRoomId);
    },
    retry: shouldRetryQuery,
    structuralSharing: (oldMessages, newMessages) => {
      const mergedMessages = new Map<number, Message>();

      for (const message of (oldMessages as Message[]) ?? []) {
        mergedMessages.set(message.id, message);
      }

      for (const message of newMessages as Message[]) {
        mergedMessages.set(message.id, message);
      }

      return Array.from(mergedMessages.values()).sort((a, b) => a.id - b.id);
    },
  });

  useEffect(() => {
    if (!isConnected) return;

    let isActive = true;

    function handleNewMessage(newMessage: LiveMessage) {
      if (newMessage.chatRoomId !== chatRoomId) return;
      queryClient.setQueryData<Message[]>(
        ["messages", chatRoomId],
        (oldMessages) => {
          if (!oldMessages) return [newMessage];
          if (oldMessages.some((message) => message.id === newMessage.id)) {
            return oldMessages;
          }
          return [...oldMessages, newMessage];
        },
      );
    }

    socket.on("new-message", handleNewMessage);

    joinChatRoom(
      chatRoomId,
      (error) => {
        if (!isActive) return;
        setJoinError(error);
      },
      (joined) => {
        if (!isActive) return;
        setIsJoined(joined);
      },
      () => {
        if (!isActive) return;
        queryClient.invalidateQueries({
          queryKey: ["messages", chatRoomId],
        });
      },
    );
    return () => {
      isActive = false;
      setIsJoined(false);
      socket.off("new-message", handleNewMessage);
      socket.emit("leave-chat", { chatRoomId });
    };
  }, [chatRoomId, isConnected, queryClient]);

  return {
    messages,
    isPending,
    isError,
    isSuccess,
    joinError,
    isJoined,
  };
}
