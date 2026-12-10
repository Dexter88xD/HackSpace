const previewableFileTypes = new Set(["JPG", "PNG", "TXT", "CSV", "PDF"]);

export function isPreviewableFileType(fileType: string): boolean {
  return previewableFileTypes.has(fileType);
}
