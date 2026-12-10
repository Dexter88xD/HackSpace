export interface TeamSubmission {
  submittedAt: string | null;
  isSubmitted: boolean;
  filesLimit: number;
  fileMaxSize: number;
  files: { id: string; name: string; fileType: string }[];
  blocked: Record<"upload" | "delete" | "submit" | "unsubmit", string | null>;
}

export type SubmissionMutationAction =
  | { type: "upload"; files: File[] }
  | { type: "delete"; id: string }
  | { type: "status"; submitted: boolean };
