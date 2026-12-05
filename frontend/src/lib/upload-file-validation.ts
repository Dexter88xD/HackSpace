import Papa from "papaparse";

type UploadFormat = "JPG" | "PNG" | "PDF" | "DOCX" | "PPTX" | "TXT" | "CSV";

const jpeg = { format: "JPG", mimeTypes: ["image/jpeg"] } as const;
const formats: Record<
  string,
  { format: UploadFormat; mimeTypes: readonly string[] }
> = {
  ".jpg": jpeg,
  ".jpeg": jpeg,
  ".png": { format: "PNG", mimeTypes: ["image/png"] },
  ".pdf": { format: "PDF", mimeTypes: ["application/pdf"] },
  ".docx": {
    format: "DOCX",
    mimeTypes: [
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ],
  },
  ".pptx": {
    format: "PPTX",
    mimeTypes: [
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ],
  },
  ".txt": { format: "TXT", mimeTypes: ["text/plain"] },
  ".csv": { format: "CSV", mimeTypes: ["text/csv", "application/csv"] },
};

export const submissionFileAccept = Object.keys(formats).join(",");

export class UploadValidationError extends Error {}

async function isOfficeDocument(
  bytes: Uint8Array,
  format: "DOCX" | "PPTX",
): Promise<boolean> {
  if (bytes.length < 22) return false;
  const { unzipSync } = await import("fflate");
  const wordPart = "word/document.xml";
  const slidesPart = "ppt/presentation.xml";
  const required = new Set([
    "[Content_Types].xml",
    "_rels/.rels",
    format === "DOCX" ? wordPart : slidesPart,
  ]);
  const other = format === "DOCX" ? slidesPart : wordPart;
  let entryCount = 0;
  let hasOtherFormat = false;

  unzipSync(bytes, {
    filter({ name, originalSize }) {
      if (++entryCount > 10_000) throw new Error("Too many ZIP entries");
      if (name === other) hasOtherFormat = true;
      if (originalSize > 0) required.delete(name);
      return false; // Inspect the directory without extracting any entries.
    },
  });

  return required.size === 0 && !hasOtherFormat;
}

function isCsv(text: string): boolean {
  let valid = true;
  Papa.parse<string[]>(text, {
    skipEmptyLines: true,
    step({ errors }, parser) {
      if (errors.some((error) => error.code !== "UndetectableDelimiter")) {
        valid = false;
        parser.abort();
      }
    },
  });
  return valid;
}

async function matchesFormat(file: File, format: UploadFormat, mimeType: string) {
  switch (format) {
    case "JPG":
    case "PNG":
    case "PDF": {
      const { filetypemime } = await import("magic-bytes.js");
      const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
      return filetypemime(bytes).includes(mimeType);
    }
    case "DOCX":
    case "PPTX":
      return isOfficeDocument(new Uint8Array(await file.arrayBuffer()), format);
    case "TXT":
    case "CSV": {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (bytes.includes(0) || bytes.length <= 0) return false;
      const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      return format === "TXT" || isCsv(text);
    }
  }
}

export async function validateUploadFile(
  file: File,
  allowedFormats?: readonly UploadFormat[],
) {
  const dot = file.name.lastIndexOf(".");
  const config = dot > 0 ? formats[file.name.slice(dot).toLowerCase()] : undefined;
  const mimeType = file.type.toLowerCase();
  if (
    !config ||
    !config.mimeTypes.includes(mimeType) ||
    (allowedFormats && !allowedFormats.includes(config.format))
  ) {
    throw new UploadValidationError(
      `${file.name}: File extension and type must match a supported format.`,
    );
  }

  const valid = await matchesFormat(file, config.format, mimeType).catch(() => false);
  if (!valid) {
    throw new UploadValidationError(
      `${file.name}: File contents do not match the ${config.format} format.`,
    );
  }
}
