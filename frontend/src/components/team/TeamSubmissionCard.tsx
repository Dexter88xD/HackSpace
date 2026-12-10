import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import {
  deleteSubmissionFile,
  getSubmission,
  setSubmissionStatus,
  submissionDownloadUrl,
  uploadSubmissionFile,
} from "@/api/team-submission";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FileUploadProgress } from "@/components/file/FileUploadProgress";
import {
  FileUpload,
  FileUploadDropzone,
  FileUploadTrigger,
} from "@/components/ui/file-upload";
import { shouldRetryQuery } from "@/lib/query-retry";
import { formatFileSize } from "@/lib/file-size";
import {
  submissionFileAccept,
  UploadValidationError,
} from "@/lib/upload-file-validation";
import { isPreviewableFileType } from "@/types/file";
import FilePreview from "../file/FilePreview";
import type { SubmissionMutationAction } from "@/types/team-submission";
import { TeamSubmission } from "@/types/team-submission";

export function TeamSubmissionCard({ teamId }: { teamId: number }) {
  const queryClient = useQueryClient();
  const queryKey = ["team-submission", teamId];
  const [selection, setSelection] = useState<File[]>([]);
  const [fileError, setFileError] = useState("");
  const [uploading, setUploading] = useState<{
    name: string;
    percent?: number;
  } | null>(null);
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => getSubmission(teamId, signal),
    retry: shouldRetryQuery,
    refetchInterval: 4000,
  });

  const mutation = useMutation({
    mutationFn: async (action: SubmissionMutationAction) => {
      switch (action.type) {
        case "upload":
          for (const file of action.files) {
            setUploading({ name: file.name });
            const next = await uploadSubmissionFile(teamId, file, (percent) => {
              setUploading({ name: file.name, percent });
            });
            queryClient.setQueryData<TeamSubmission>(queryKey, next);
          }
          break;
        case "delete":
          queryClient.setQueryData(
            queryKey,
            await deleteSubmissionFile(teamId, action.id),
          );
          break;
        case "status":
          queryClient.setQueryData(
            queryKey,
            await setSubmissionStatus(teamId, action.submitted),
          );
      }
    },
    onMutate: () => queryClient.cancelQueries({ queryKey }),
    onSettled: async () => {
      setSelection([]);
      setUploading(null);
      await queryClient.invalidateQueries({ queryKey });
    },
  });

  function run(action: SubmissionMutationAction) {
    setFileError("");
    mutation.mutate(action);
  }

  const submission = query.data;
  const error = mutation.error;
  let uploadMessage: string | undefined;
  if (error instanceof UploadValidationError) {
    uploadMessage = error.message;
  } else if (isAxiosError<{ message?: string }>(error)) {
    uploadMessage =
      error.response?.status === 413
        ? "This file is too large. Choose a smaller file."
        : error.response?.data?.message;
  }
  const busy = mutation.isPending;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Submission</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {query.isPending && <p role="status">Loading submission…</p>}
        {query.isError && (
          <div className="space-y-2">
            <p role="alert">Could not load the latest submission details.</p>
            <Button variant="outline" onClick={() => void query.refetch()}>
              Retry
            </Button>
          </div>
        )}
        {query.isSuccess && submission && (
          <>
            <p role="status" className="text-sm">
              {submission.submittedAt
                ? `Submitted on ${new Date(submission.submittedAt).toLocaleString()}`
                : "Draft"}
            </p>
            {submission.files.length > 0 ? (
              <ul
                aria-label="Submission files"
                className="divide-y rounded-md border"
              >
                {submission.files.map((file) => (
                  <li
                    key={file.id}
                    className="flex items-center justify-between gap-2 p-2"
                  >
                    {isPreviewableFileType(file.fileType) ? (
                      <FilePreview
                        trigger={
                          <Button variant="link" className="cursor-pointer">
                            {file.name}
                          </Button>
                        }
                        fileName={file.name}
                        teamId={teamId}
                        fileId={file.id}
                        fileType={file.fileType}
                      />
                    ) : (
                      <span className="min-w-0 break-words">{file.name}</span>
                    )}

                    <div className="flex gap-2">
                      <a href={submissionDownloadUrl(teamId, file.id)}>
                        <Button
                          size="sm"
                          disabled={busy}
                          aria-label={`Download ${file.name}`}
                        >
                          Download
                        </Button>
                      </a>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy || !!submission.blocked.delete}
                        aria-label={`Delete ${file.name}`}
                        onClick={() => run({ type: "delete", id: file.id })}
                      >
                        Delete
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : !uploading ? (
              <p className="text-sm text-muted-foreground">
                No files uploaded yet.
              </p>
            ) : null}
            {submission.blocked.upload ? (
              <p className="text-sm text-muted-foreground">
                {submission.blocked.upload}
              </p>
            ) : (
              <FileUpload
                value={selection}
                onValueChange={setSelection}
                onAccept={(files) => mutation.mutate({ type: "upload", files })}
                onFileReject={(file, reason) =>
                  setFileError(`${file.name}: ${reason}`)
                }
                accept={submissionFileAccept}
                maxFiles={submission.filesLimit - submission.files.length}
                maxSize={submission.fileMaxSize}
                multiple
                disabled={busy}
              >
                <FileUploadDropzone
                  onClick={() => setFileError("")}
                  onDrop={() => setFileError("")}
                  className="flex flex-col items-center gap-3 rounded-md border border-dashed p-5 text-center"
                >
                  <p className="text-sm">
                    Drop files here or choose files to upload.
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {submission.files.length} of {submission.filesLimit} files.
                    Maximum {formatFileSize(submission.fileMaxSize)} per file.
                  </p>
                  <FileUploadTrigger
                    render={<Button type="button" variant="outline" />}
                  >
                    Choose files
                  </FileUploadTrigger>
                </FileUploadDropzone>
              </FileUpload>
            )}
            {uploading && (
              <FileUploadProgress
                name={uploading.name}
                percent={uploading.percent}
              />
            )}
            <Button
              disabled={
                busy ||
                !!(submission.isSubmitted
                  ? submission.blocked.unsubmit
                  : submission.blocked.submit)
              }
              onClick={() =>
                run({ type: "status", submitted: !submission.isSubmitted })
              }
            >
              {submission.isSubmitted ? "Unsubmit" : "Submit"}
            </Button>
            {!submission.isSubmitted &&
              submission.blocked.submit &&
              submission.blocked.submit !== submission.blocked.upload && (
                <p className="text-sm text-muted-foreground">
                  {submission.blocked.submit}
                </p>
              )}
            {busy && !uploading && (
              <p role="status" className="text-sm">
                Updating submission…
              </p>
            )}
            {(fileError || error) && (
              <p role="alert" className="text-sm text-destructive">
                {uploadMessage ??
                  (error ? "Could not update the submission." : fileError)}
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
