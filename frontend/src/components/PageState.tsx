import { Link } from "react-router-dom";
import type { LucideIcon } from "lucide-react";

type PageStateProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  backTo: string;
  backLabel: string;
  onRetry?: () => void;
};

export default function PageState({
  icon: Icon,
  title,
  description,
  backTo,
  backLabel,
  onRetry,
}: PageStateProps) {
  return (
    <section className="mx-auto flex min-h-[60vh] max-w-2xl items-center justify-center px-4 py-12">
      <div
        role="alert"
        className="w-full rounded-xl border bg-card px-6 py-12 text-center shadow-sm"
      >
        <div className="mx-auto mb-5 flex size-16 items-center justify-center rounded-full bg-muted">
          <Icon
            className="size-8 text-muted-foreground"
            aria-hidden="true"
          />
        </div>

        <h1 className="text-2xl font-semibold">{title}</h1>

        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-muted-foreground">
          {description}
        </p>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            to={backTo}
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {backLabel}
          </Link>

          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Try Again
            </button>
          )}
        </div>
      </div>
    </section>
  );
}