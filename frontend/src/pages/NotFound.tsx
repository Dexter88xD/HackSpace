import { FileQuestion } from "lucide-react";
import PageState from "@/components/PageState";

export default function NotFound() {
  return (
    <PageState
      icon={FileQuestion}
      title="Page not found"
      description="The page you're looking for doesn't exist or may have been removed."
      backTo="/"
      backLabel="Back to Home"
    />
  );
}