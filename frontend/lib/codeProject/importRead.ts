import { DEPENDENCY_FOLDERS, type RawEntry } from "./importScan";
import { listZip, stripCommonRoot } from "./unzip";

/** A file the writer gave us, readable on demand. Nothing is read until it is ticked and imported. */
export interface SourceFile extends RawEntry {
  readonly read: () => Promise<Uint8Array>;
}

export interface ImportSource {
  /** The folder or zip's own name, offered as the project name. */
  readonly name: string;
  readonly files: readonly SourceFile[];
}

const bytesOf = async (file: File): Promise<Uint8Array> => new Uint8Array(await file.arrayBuffer());

const nameWithoutZip = (name: string) => name.replace(/\.zip$/i, "");

/** A zip chosen or dropped as a file. */
export async function sourceFromZip(file: File): Promise<ImportSource> {
  const listed = stripCommonRoot(listZip(await bytesOf(file)));
  return { name: nameWithoutZip(file.name), files: listed.map((f) => ({ path: f.path, size: f.size, read: f.read })) };
}

/** What `<input type="file" webkitdirectory>` returns: every file with its path from the picked folder's parent. */
export function sourceFromDirectoryInput(files: FileList | readonly File[]): ImportSource {
  const list = Array.from(files);
  const root = (list[0]?.webkitRelativePath ?? "").split("/")[0];
  return {
    name: root,
    files: list.map((file) => ({
      path: file.webkitRelativePath.split("/").slice(1).join("/"),
      size: file.size,
      read: () => bytesOf(file),
    })),
  };
}

/** Files picked or dropped one by one. A zip among them is opened, as it is on a drop. */
export async function sourceFromFiles(files: readonly File[]): Promise<ImportSource | null> {
  const zip = files.find((file) => /\.zip$/i.test(file.name));
  if (zip) return sourceFromZip(zip);
  return files.length === 0 ? null : { name: "", files: files.map((file) => ({ path: file.name, size: file.size, read: () => bytesOf(file) })) };
}

const readBatch = (reader: FileSystemDirectoryReader) => new Promise<FileSystemEntry[]>((done, fail) => reader.readEntries(done, fail));

async function walk(dir: FileSystemDirectoryEntry, prefix: string, out: SourceFile[]): Promise<void> {
  const reader = dir.createReader();
  // `readEntries` hands back a batch at a time and an empty one at the end.
  for (let batch = await readBatch(reader); batch.length > 0; batch = await readBatch(reader)) {
    for (const entry of batch) {
      const path = `${prefix}${entry.name}`;
      if (entry.isDirectory) {
        // These folders are never imported, so they are not opened: a node_modules can hold a hundred thousand files.
        if (entry.name === ".git" || DEPENDENCY_FOLDERS.has(entry.name)) out.push({ path: `${path}/.not-opened`, size: 0, read: async () => new Uint8Array() });
        else await walk(entry as FileSystemDirectoryEntry, `${path}/`, out);
      } else {
        const file = await new Promise<File>((done, fail) => (entry as FileSystemFileEntry).file(done, fail));
        out.push({ path, size: file.size, read: () => bytesOf(file) });
      }
    }
  }
}

/** A folder, a zip or several files dropped on the dialog or the explorer; null when the drop held nothing usable. */
export async function sourceFromDrop(data: DataTransfer): Promise<ImportSource | null> {
  const items = Array.from(data.items ?? []);
  const entries = items.map((item) => item.webkitGetAsEntry?.() ?? null);
  const dir = entries.find((e): e is FileSystemDirectoryEntry => e !== null && e.isDirectory);
  if (dir) {
    const files: SourceFile[] = [];
    await walk(dir, "", files);
    return { name: dir.name, files };
  }
  return sourceFromFiles(Array.from(data.files));
}
