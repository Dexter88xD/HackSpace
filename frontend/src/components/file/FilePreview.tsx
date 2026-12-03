import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getFileURL, getPreviewText, submissionDownloadUrl } from "@/api/team-submission";
import { isPreviewableFileType, type FilePreviewProps } from "@/types/file";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "../ui/dialog";
import CsvPreview from "./CsvPreview";

function FilePreview({ trigger, fileName, teamId, fileId, fileType }: FilePreviewProps) {
  const [open, setOpen] = useState(false);
  const isTextFile = fileType === "TXT" || fileType === "CSV";
  const supported = isPreviewableFileType(fileType);
  const { data: preview, isError } = useQuery({
    queryKey: ["file-preview", teamId, fileId, fileType],
    enabled: open && supported,
    queryFn: ({ signal }) =>
      isTextFile
        ? getPreviewText(teamId, fileId, signal)
        : getFileURL(teamId, fileId, signal),
  });

  function renderPreview() {
    if (!supported) return <p>Preview unavailable for this file type.</p>;
    if (isError) return <p role="alert">Could not load the preview.</p>;
    if (preview === undefined) return <p role="status">Loading preview…</p>;

    switch (fileType) {
      case "TXT":
        return (
          <pre className="max-h-[70vh] min-w-0 overflow-auto whitespace-pre-wrap break-words">
            {preview || "This file is empty."}
          </pre>
        );
      case "CSV":
        return <CsvPreview text={preview} />;
      case "PDF":
        return (
          <iframe
            src={preview}
            title={`PDF preview of ${fileName}`}
            className="h-[70vh] w-full"
          />
        );
      default:
        return <img src={preview} alt={fileName} className="max-h-[70vh] w-full object-contain" />;
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-auto sm:max-w-2xl">
        <DialogHeader className="min-w-0 pr-8">
          <DialogTitle className="break-words">{fileName}</DialogTitle>
        </DialogHeader>
        {renderPreview()}
        <a className="w-fit underline" href={submissionDownloadUrl(teamId, fileId)}>
          Download file
        </a>
      </DialogContent>
    </Dialog>
  );
}

export default FilePreview;
