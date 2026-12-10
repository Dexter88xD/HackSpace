import type { LucideIcon } from "lucide-react";

export type PageStateProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  backTo: string;
  backLabel: string;
  onRetry?: () => void;
};
