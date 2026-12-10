import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { Check, Copy, KeyRound, Trash2 } from "lucide-react";

import {
  issueApiKey,
  listApiKeys,
  revokeApiKey,
} from "@/api/api-keys";
import type { IssuedApiKey } from "@/types/api-key";
import { shouldRetryQuery } from "@/lib/query-retry";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

function getErrorMessage(error: unknown, fallback: string): string {
  if (!isAxiosError(error)) return fallback;
  const message = error.response?.data?.message;
  if (Array.isArray(message)) return message.map(String).join(", ");
  if (typeof message === "string") return message;
  return fallback;
}

export function ProfileApiKey() {
  const queryClient = useQueryClient();
  const [issuedKey, setIssuedKey] = useState<IssuedApiKey | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);

  const keysQuery = useQuery({
    queryKey: ["api-keys", "me"],
    queryFn: listApiKeys,
    retry: shouldRetryQuery,
  });

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const issueMutation = useMutation({
    mutationFn: issueApiKey,
    onSuccess: (created) => {
      setIssuedKey(created);
      setCopied(false);
      setCopyError(false);
      void queryClient.invalidateQueries({ queryKey: ["api-keys", "me"] });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: revokeApiKey,
    onSuccess: (_data, revokedId) => {
      setConfirmRevoke(false);
      setIssuedKey((current) => (current?.id === revokedId ? null : current));
      void queryClient.invalidateQueries({ queryKey: ["api-keys", "me"] });
    },
  });

  const activeKey = keysQuery.data?.[0] ?? null;

  async function handleCopy() {
    if (!issuedKey) return;
    try {
      await navigator.clipboard.writeText(issuedKey.apiKey);
      setCopied(true);
      setCopyError(false);
    } catch {
      setCopyError(true);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="h-4 w-4" />
          Public API Key
        </CardTitle>
        <CardDescription>
          Use your API key in the <code>X-API-Key</code> header to access the{" "}
          <a
            href="/api/docs"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4 hover:text-foreground"
          >
            public API
          </a>
          . Each account can have one active key at a time.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {issuedKey && (
          <div className="space-y-2 rounded-lg border border-border bg-muted/50 p-3">
            <p className="text-sm font-medium">
              Copy your API key now — it won&apos;t be shown again.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <code className="flex-1 overflow-x-auto rounded-md bg-background px-2.5 py-1.5 font-mono text-xs break-all ring-1 ring-border">
                {issuedKey.apiKey}
              </code>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleCopy()}
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Copy
                  </>
                )}
              </Button>
            </div>
            {copyError && (
              <p role="alert" className="text-xs text-destructive">
                Could not access clipboard. Select and copy the key manually.
              </p>
            )}
            <div className="flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setIssuedKey(null)}
              >
                Dismiss
              </Button>
            </div>
          </div>
        )}

        {issueMutation.isError && (
          <p role="alert" className="text-sm text-destructive">
            {getErrorMessage(
              issueMutation.error,
              "Failed to issue API key. Please try again.",
            )}
          </p>
        )}

        {revokeMutation.isError && (
          <p role="alert" className="text-sm text-destructive">
            {getErrorMessage(
              revokeMutation.error,
              "Failed to revoke API key. Please try again.",
            )}
          </p>
        )}

        {keysQuery.isPending ? (
          <p role="status" className="text-sm text-muted-foreground">
            Loading API key…
          </p>
        ) : keysQuery.isError ? (
          <div role="alert" className="text-sm text-destructive">
            Could not load API key.
            <Button
              type="button"
              variant="link"
              onClick={() => void keysQuery.refetch()}
            >
              Retry
            </Button>
          </div>
        ) : activeKey ? (
          <div className="flex flex-col gap-3 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-medium">Active API key</p>
              <p className="truncate font-mono text-xs text-muted-foreground">
                ID: {activeKey.id}
              </p>
              <p className="text-xs text-muted-foreground">
                Created {new Date(activeKey.createdAt).toLocaleString()}
              </p>
            </div>

            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={revokeMutation.isPending}
              onClick={() => {
                revokeMutation.reset();
                setConfirmRevoke(true);
              }}
            >
              <Trash2 className="h-4 w-4" />
              {revokeMutation.isPending ? "Revoking..." : "Revoke"}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              You don&apos;t have an active API key yet.
            </p>
            <Button
              type="button"
              disabled={issueMutation.isPending}
              onClick={() => {
                issueMutation.reset();
                revokeMutation.reset();
                issueMutation.mutate();
              }}
            >
              {issueMutation.isPending ? "Issuing..." : "Issue API Key"}
            </Button>
          </div>
        )}
      </CardContent>

      <AlertDialog open={confirmRevoke} onOpenChange={setConfirmRevoke}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke this API key?</AlertDialogTitle>
            <AlertDialogDescription>
              Any scripts or integrations using this key will immediately stop
              working. You can issue a new key afterwards.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={revokeMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={revokeMutation.isPending || !activeKey}
              onClick={() => activeKey && revokeMutation.mutate(activeKey.id)}
            >
              {revokeMutation.isPending ? "Revoking..." : "Revoke"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
