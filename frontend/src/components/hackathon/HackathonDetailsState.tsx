import { AlertCircle, FileQuestion, ShieldAlert } from "lucide-react";
import type { HackathonDetailsStateProps } from "@/types/hackathon-management";
import PageState from "@/components/PageState";

const stateConfig = {
  invalid: {
    icon: ShieldAlert,
    title: "Invalid hackathon ID",
    description: "The link you followed contains an invalid hackathon ID.",
  },
  "not-found": {
    icon: FileQuestion,
    title: "Hackathon not found",
    description:
      "The hackathon you're looking for doesn't exist or may have been removed.",
  },
  error: {
    icon: AlertCircle,
    title: "Unable to load hackathon",
    description:
      "Something went wrong while loading the details. Please try again.",
  },
  forbidden: {
    icon: ShieldAlert,
    title: "Access denied",
    description: "You don't have permission to edit this hackathon.",
  },
};

export default function HackathonDetailsState({
  variant,
  onRetry,
}: HackathonDetailsStateProps) {
  const { icon, title, description } = stateConfig[variant];

  return (
    <PageState
      icon={icon}
      title={title}
      description={description}
      backTo="/hackathon-explorer"
      backLabel="Back to Explorer"
      onRetry={variant === "error" ? onRetry : undefined}
    />
  );
}