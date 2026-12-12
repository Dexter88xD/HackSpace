import { socket } from "@/api/socket";
import { useEffect, useState } from "react";

export function useSocket(userId: number | undefined) {
  const [isConnected, setIsConnected] = useState(socket.connected);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  useEffect(() => {
    if(!userId) return;
  
  
    function onConnect() {
      setIsConnected(true);
      setConnectionError(null);
    }

    function onDisconnect() {
      setIsConnected(false);
    }

    function onConnectError(error: Error) {
      setIsConnected(false);
      setConnectionError(error.message || "Unable to connect to server.");
    }

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);

    socket.connect();

    return () => {
      socket.disconnect();
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
      setIsConnected(false);
      setConnectionError(null);
    };
  }, [userId]);

  return { socket, isConnected, connectionError};
}
