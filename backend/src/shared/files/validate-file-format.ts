import { BadRequestException } from '@nestjs/common';
import { filetypemime } from 'magic-bytes.js';
import Papa from 'papaparse';
import { fromBufferPromise } from 'yauzl';
import { FileType } from './file-type';

const signatureMimeTypes = {
  [FileType.JPG]: 'image/jpeg',
  [FileType.PNG]: 'image/png',
  [FileType.PDF]: 'application/pdf',
};

const officeDocumentParts = {
  [FileType.DOCX]: 'word/document.xml',
  [FileType.PPTX]: 'ppt/presentation.xml',
};

const maxOfficeEntries = 10_000;

function decodeText(buffer: Buffer): string | null {
  if (buffer.includes(0) || buffer.length <= 0) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return null;
  }
}

function isCsv(text: string): boolean {
  let valid = true;
  Papa.parse<string[]>(text, {
    skipEmptyLines: true,
    step({ errors }, parser) {
      // A single-column CSV may have no detectable delimiter.
      if (errors.some((error) => error.code !== 'UndetectableDelimiter')) {
        valid = false;
        parser.abort();
      }
    },
  });
  return valid;
}

async function isOfficeDocument(
  buffer: Buffer,
  type: FileType.DOCX | FileType.PPTX,
): Promise<boolean> {
  try {
    const archive = await fromBufferPromise(buffer, { strictFileNames: true });
    try {
      if (archive.entryCount > maxOfficeEntries) return false;
      const requiredParts = new Set([
        '[Content_Types].xml',
        '_rels/.rels',
        officeDocumentParts[type],
      ]);
      const otherDocumentPart =
        officeDocumentParts[
          type === FileType.DOCX ? FileType.PPTX : FileType.DOCX
        ];

      for await (const entry of archive.eachEntry()) {
        if (entry.fileName === otherDocumentPart) return false;
        if (entry.uncompressedSize > 0) requiredParts.delete(entry.fileName);
      }
      return requiredParts.size === 0;
    } finally {
      archive.close();
    }
  } catch {
    return false;
  }
}

export async function validateFileFormat(buffer: Buffer, type: FileType) {
  let valid: boolean;

  switch (type) {
    case FileType.TXT:
    case FileType.CSV: {
      const text = decodeText(buffer);
      valid = text !== null && (type === FileType.TXT || isCsv(text));
      break;
    }
    case FileType.DOCX:
    case FileType.PPTX:
      valid = await isOfficeDocument(buffer, type);
      break;
    default:
      valid = filetypemime(buffer).includes(signatureMimeTypes[type]);
  }

  if (!valid) {
    throw new BadRequestException(
      `File contents do not match the ${type} format`,
    );
  }
}
