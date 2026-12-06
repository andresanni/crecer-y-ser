import { zipSync } from 'fflate';
import { PdfGenerationError } from './pdfError';

const DEFAULT_MAX_ZIP_BYTES = 100 * 1024 * 1024;

export function sanitizePdfFilename(name: string, maxLength = 180): string {
  return [...name]
    .map((char) => (char.charCodeAt(0) < 32 || '<>:"/\\|?*'.includes(char) ? '_' : char))
    .join('')
    .slice(0, maxLength);
}

export function sanitizePathSegment(segment: string, maxLength = 80): string {
  const sanitized = sanitizePdfFilename(segment, maxLength)
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '');
  return sanitized || 'sin-nombre';
}

export function stripZipExtension(zipFilename: string): string {
  return zipFilename.replace(/\.zip$/i, '').trim() || 'DOCUMENTOS';
}

export interface InMemoryPdfEntry {
  baseFilename: string;
  bytes: Uint8Array;
  folderSegments?: string[];
}

export interface InMemoryTextFileEntry {
  filename: string;
  content: string;
  folderSegments?: string[];
}

export interface BuildZipOptions {
  rootFolder?: string;
  textFiles?: InMemoryTextFileEntry[];
  maxTotalBytes?: number;
}

export interface ResolvedArchiveEntry {
  folderSegments: string[];
  filename: string;
  fullPath: string;
  bytes: Uint8Array;
}

export function resolveArchiveEntries(
  entries: InMemoryPdfEntry[],
  options: BuildZipOptions = {},
): ResolvedArchiveEntry[] {
  if (!entries || !entries.length) {
    throw new PdfGenerationError('No hay documentos para empaquetar.', 422);
  }

  const maxTotalBytes = options.maxTotalBytes ?? DEFAULT_MAX_ZIP_BYTES;
  const rootSegments = options.rootFolder ? [sanitizePathSegment(options.rootFolder, 90)] : [];
  const usedPaths = new Set<string>();
  const resolved: ResolvedArchiveEntry[] = [];
  let totalBytes = 0;

  const registerFile = (
    rawFolderSegments: string[] | undefined,
    rawBase: string,
    extension: string,
    bytes: Uint8Array,
    maxBaseLength: number,
  ) => {
    const cleanFolders = [
      ...rootSegments,
      ...(rawFolderSegments || []).map((segment) => sanitizePathSegment(segment, 70)),
    ];
    const folderPrefix = cleanFolders.length > 0 ? `${cleanFolders.join('/')}/` : '';
    const safeBase =
      sanitizePdfFilename(rawBase, maxBaseLength).replace(/[. ]+$/g, '') || 'documento';

    let filename = `${safeBase}${extension}`;
    let duplicate = 2;
    let normalizedKey = `${folderPrefix}${filename}`.normalize('NFC').toLocaleLowerCase('es');

    while (usedPaths.has(normalizedKey)) {
      filename = `${safeBase} (${duplicate})${extension}`;
      duplicate += 1;
      normalizedKey = `${folderPrefix}${filename}`.normalize('NFC').toLocaleLowerCase('es');
    }

    usedPaths.add(normalizedKey);
    resolved.push({
      folderSegments: cleanFolders,
      filename,
      fullPath: `${folderPrefix}${filename}`,
      bytes,
    });
  };

  const hasSubfolders =
    rootSegments.length > 0 || entries.some((entry) => (entry.folderSegments?.length || 0) > 0);
  const pdfBaseMaxLength = hasSubfolders ? 100 : 180;

  for (const entry of entries) {
    if (!entry.bytes || entry.bytes.byteLength === 0) {
      throw new PdfGenerationError('El documento PDF está vacío.', 422);
    }
    totalBytes += entry.bytes.byteLength;
    if (totalBytes > maxTotalBytes) {
      throw new PdfGenerationError('El lote supera el límite de tamaño permitido.', 422);
    }

    registerFile(
      entry.folderSegments,
      entry.baseFilename.replace(/\.pdf$/i, ''),
      '.pdf',
      entry.bytes,
      pdfBaseMaxLength,
    );
  }

  const encoder = new TextEncoder();
  for (const textFile of options.textFiles || []) {
    const bytes = encoder.encode(textFile.content);
    totalBytes += bytes.byteLength;
    if (totalBytes > maxTotalBytes) {
      throw new PdfGenerationError('El lote supera el límite de tamaño permitido.', 422);
    }
    const dotIndex = textFile.filename.lastIndexOf('.');
    const hasExt = dotIndex > 0;
    const rawBase = hasExt ? textFile.filename.slice(0, dotIndex) : textFile.filename;
    const extension = hasExt ? textFile.filename.slice(dotIndex) : '.txt';
    registerFile(textFile.folderSegments, rawBase, extension, bytes, 80);
  }

  return resolved;
}

export function buildInMemoryPdfZip(
  entries: InMemoryPdfEntry[],
  options: BuildZipOptions = {},
): Blob {
  const resolved = resolveArchiveEntries(entries, options);
  const files: Record<string, Uint8Array> = {};
  for (const item of resolved) {
    files[item.fullPath] = item.bytes;
  }

  const zipped = zipSync(files, { level: 0 });
  return new Blob([new Uint8Array(zipped)], { type: 'application/zip' });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
