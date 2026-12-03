import type { ReactElement } from "react";

const previewableFileTypes = new Set(["JPG", "PNG", "TXT", "CSV", "PDF"]);

export function isPreviewableFileType(fileType: string): boolean {
  return previewableFileTypes.has(fileType);
}

export type FilePreviewProps = {
  trigger: ReactElement;
  fileName: string;
  teamId: number;
  fileId: string;
  fileType: string;
};
