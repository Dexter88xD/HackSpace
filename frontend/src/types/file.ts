import type { ReactElement } from "react";

export type FilePreviewProps = {
  trigger: ReactElement;
  fileName: string;
  teamId: number;
  fileId: string;
  fileType: string;
};
