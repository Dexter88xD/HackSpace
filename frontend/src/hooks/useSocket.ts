import { socket } from "@/api/socket";
import { useEffect, useState } from "react";

export function useSocket(enabled: boolean) {
  const [isConnected, setIsConnected] = useState(socket.connected);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  useEffect(() => {
    if(!enabled) return;
  
    function onConnect() {
      setIsConnected(true);
      setConnectionError(null);
    }

    function onDisconnect() {
      setIsConnected(false);
    }

    function onConnectError(error: Error) {
      setIsConnected(false);
      setConnectionError(error.message || "Unable to connect to chat.");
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
  }, [enabled]);

  return { socket, isConnected, connectionError};
}
