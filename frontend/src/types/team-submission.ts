export interface TeamSubmission {
  submittedAt: string | null;
  isSubmitted: boolean;
  filesLimit: number;
  fileMaxSize: number;
  files: { id: string; name: string; fileType: string }[];
  blocked: Record<"upload" | "delete" | "submit" | "unsubmit", string | null>;
}
