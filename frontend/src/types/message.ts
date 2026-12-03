export type Message = {
  id: number;
  content: string
  sentAt: string;
  chatRoomId: number;
  sender: {
    id: number;
    username: string;
  } | null;
};

export type SendMessageAck = {
    success: boolean,
    error?: string,
}
