export type PresenceStatus = "online" | "offline" | "unknown";

export default function PresenceIndicator({
  status,
}: {
  status: PresenceStatus;
}) {
  const color =
    status === "online"
      ? "bg-green-500"
      : status === "offline"
        ? "bg-gray-400"
        : "border border-muted-foreground";

  const label =
    status === "unknown"
      ? "Status unavailable"
      : status === "online"
        ? "Online"
        : "Offline";

  return (
    <div
      role="status"
      className="mt-1 flex items-center gap-2 text-sm text-muted-foreground"
    >
      <span
        aria-hidden="true"
        className={`h-2.5 w-2.5 rounded-full ${color}`}
      />
      <span>{label}</span>
    </div>
  );
}
