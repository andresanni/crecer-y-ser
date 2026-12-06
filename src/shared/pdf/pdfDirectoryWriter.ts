import { PdfGenerationError } from './pdfError';
import {
  type BuildZipOptions,
  type InMemoryPdfEntry,
  type InMemoryTextFileEntry,
  resolveArchiveEntries,
  sanitizePathSegment,
  sanitizePdfFilename,
} from './pdfZipBuilder';

export interface WritableFileStreamLike {
  write: (data: Uint8Array | ArrayBuffer | Blob | string) => Promise<void>;
  close: () => Promise<void>;
}

export interface FileHandleLike {
  createWritable: () => Promise<WritableFileStreamLike>;
}

export interface DirectoryHandleLike {
  name: string;
  getDirectoryHandle: (
    name: string,
    options?: { create?: boolean },
  ) => Promise<DirectoryHandleLike>;
  getFileHandle: (
    name: string,
    options?: { create?: boolean },
  ) => Promise<FileHandleLike>;
}

interface DirectoryPickerWindow extends Window {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: 'read' | 'readwrite';
    startIn?: 'desktop' | 'documents' | 'downloads';
  }) => Promise<DirectoryHandleLike>;
}

export function isDirectoryExportSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof (window as DirectoryPickerWindow).showDirectoryPicker === 'function';
}

export function isDirectoryPickerAbortError(cause: unknown): boolean {
  return cause instanceof DOMException && cause.name === 'AbortError';
}

export async function pickExportBaseDirectory(
  pickerId = 'cys-pdf-exports',
): Promise<DirectoryHandleLike> {
  const picker = (window as DirectoryPickerWindow).showDirectoryPicker;
  if (typeof picker !== 'function') {
    throw new PdfGenerationError(
      'Este navegador no admite guardar directamente en una carpeta local. Usá la descarga en ZIP.',
      422,
    );
  }
  return picker({ id: pickerId, mode: 'readwrite', startIn: 'documents' });
}

async function writeBytesToFileHandle(
  handle: FileHandleLike,
  bytes: Uint8Array,
): Promise<void> {
  const writable = await handle.createWritable();
  try {
    await writable.write(new Uint8Array(bytes));
  } finally {
    await writable.close();
  }
}

export interface ScopedDirectoryWriter {
  rootFolderName: string;
  writePdf: (entry: InMemoryPdfEntry) => Promise<string>;
  writeTextFile: (entry: InMemoryTextFileEntry) => Promise<string>;
}

export async function createScopedDirectoryWriter(
  baseHandle: DirectoryHandleLike,
  rootFolder: string,
): Promise<ScopedDirectoryWriter> {
  const rootFolderName = sanitizePathSegment(rootFolder, 90);
  const rootHandle = await baseHandle.getDirectoryHandle(rootFolderName, { create: true });
  const folderCache = new Map<string, DirectoryHandleLike>();
  const usedPaths = new Set<string>();

  const ensureSubdirectory = async (
    rawSegments?: string[],
  ): Promise<{ handle: DirectoryHandleLike; prefix: string }> => {
    const cleanSegments = (rawSegments || []).map((segment) => sanitizePathSegment(segment, 70));
    if (cleanSegments.length === 0) {
      return { handle: rootHandle, prefix: '' };
    }
    let current = rootHandle;
    let builtKey = '';
    for (const segment of cleanSegments) {
      builtKey = builtKey ? `${builtKey}/${segment}` : segment;
      const cached = folderCache.get(builtKey);
      if (cached) {
        current = cached;
      } else {
        current = await current.getDirectoryHandle(segment, { create: true });
        folderCache.set(builtKey, current);
      }
    }
    return { handle: current, prefix: `${builtKey}/` };
  };

  const reserveUniqueFilename = (
    prefix: string,
    rawBase: string,
    extension: string,
    maxBaseLength: number,
  ): string => {
    const safeBase =
      sanitizePdfFilename(rawBase, maxBaseLength).replace(/[. ]+$/g, '') || 'documento';
    let filename = `${safeBase}${extension}`;
    let duplicate = 2;
    let key = `${prefix}${filename}`.normalize('NFC').toLocaleLowerCase('es');

    while (usedPaths.has(key)) {
      filename = `${safeBase} (${duplicate})${extension}`;
      duplicate += 1;
      key = `${prefix}${filename}`.normalize('NFC').toLocaleLowerCase('es');
    }

    usedPaths.add(key);
    return filename;
  };

  return {
    rootFolderName,
    writePdf: async (entry: InMemoryPdfEntry) => {
      if (!entry.bytes || entry.bytes.byteLength === 0) {
        throw new PdfGenerationError('El documento PDF está vacío.', 422);
      }
      const { handle, prefix } = await ensureSubdirectory(entry.folderSegments);
      const filename = reserveUniqueFilename(
        prefix,
        entry.baseFilename.replace(/\.pdf$/i, ''),
        '.pdf',
        100,
      );
      const fileHandle = await handle.getFileHandle(filename, { create: true });
      await writeBytesToFileHandle(fileHandle, entry.bytes);
      return `${rootFolderName}/${prefix}${filename}`;
    },
    writeTextFile: async (entry: InMemoryTextFileEntry) => {
      const { handle, prefix } = await ensureSubdirectory(entry.folderSegments);
      const dotIndex = entry.filename.lastIndexOf('.');
      const hasExt = dotIndex > 0;
      const rawBase = hasExt ? entry.filename.slice(0, dotIndex) : entry.filename;
      const extension = hasExt ? entry.filename.slice(dotIndex) : '.txt';
      const filename = reserveUniqueFilename(prefix, rawBase, extension, 80);
      const fileHandle = await handle.getFileHandle(filename, { create: true });
      await writeBytesToFileHandle(fileHandle, new TextEncoder().encode(entry.content));
      return `${rootFolderName}/${prefix}${filename}`;
    },
  };
}

export async function writePdfArchiveToDirectory(
  baseHandle: DirectoryHandleLike,
  entries: InMemoryPdfEntry[],
  options: BuildZipOptions = {},
): Promise<{ writtenCount: number; rootFolderName: string }> {
  const resolved = resolveArchiveEntries(entries, options);
  const folderCache = new Map<string, DirectoryHandleLike>();

  const ensureFolder = async (segments: string[]): Promise<DirectoryHandleLike> => {
    let current = baseHandle;
    let key = '';
    for (const segment of segments) {
      key = key ? `${key}/${segment}` : segment;
      const cached = folderCache.get(key);
      if (cached) {
        current = cached;
      } else {
        current = await current.getDirectoryHandle(segment, { create: true });
        folderCache.set(key, current);
      }
    }
    return current;
  };

  for (const item of resolved) {
    const dirHandle = await ensureFolder(item.folderSegments);
    const fileHandle = await dirHandle.getFileHandle(item.filename, { create: true });
    await writeBytesToFileHandle(fileHandle, item.bytes);
  }

  return {
    writtenCount: resolved.length,
    rootFolderName: options.rootFolder ? sanitizePathSegment(options.rootFolder, 90) : baseHandle.name,
  };
}
