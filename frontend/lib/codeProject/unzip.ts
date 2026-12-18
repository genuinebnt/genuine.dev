/** A file inside a zip: its path and size are known from the directory; its bytes are read only when asked. */
export interface ZipFile {
  readonly path: string;
  readonly size: number;
  readonly read: () => Promise<Uint8Array>;
}

/** Larger than this and the zip is refused outright: it is not a source tree a post could ever hold. */
export const MAX_ZIP_ENTRIES = 20000;
/** A single entry is never inflated past this, whatever its header claims (a zip bomb names a small size and lies). */
const MAX_INFLATED = 1024 * 1024;

const u16 = (b: DataView, at: number) => b.getUint16(at, true);
const u32 = (b: DataView, at: number) => b.getUint32(at, true);

async function inflate(data: Uint8Array, limit: number): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      await reader.cancel();
      throw new Error("A file in the zip is far larger than it says");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

/** Whether a name inside a zip may become a path: relative, no `..`, not a folder marker. */
function safePath(name: string): string | null {
  const path = name.replace(/\\/g, "/");
  if (path.endsWith("/") || path.startsWith("/") || /^[a-z]:/i.test(path)) return null;
  return path.split("/").some((part) => part === ".." || part === "") ? null : path;
}

/** The files of a zip, stored or deflated, read from its central directory. Throws a sentence for a file that is not a zip. */
export function listZip(bytes: Uint8Array): ZipFile[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
    if (u32(view, i) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end === -1) throw new Error("This does not look like a zip file");
  const count = u16(view, end + 10);
  if (count > MAX_ZIP_ENTRIES) throw new Error(`The zip holds ${count} files, too many to read here`);
  let at = u32(view, end + 16);
  const files: ZipFile[] = [];
  const decoder = new TextDecoder();
  for (let n = 0; n < count; n++) {
    if (at + 46 > bytes.length || u32(view, at) !== 0x02014b50) throw new Error("The zip's file list is damaged");
    const flags = u16(view, at + 8);
    const method = u16(view, at + 10);
    const compressed = u32(view, at + 20);
    const size = u32(view, at + 24);
    const nameLength = u16(view, at + 28);
    const extraLength = u16(view, at + 30);
    const commentLength = u16(view, at + 32);
    const local = u32(view, at + 42);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + extraLength + commentLength;
    const path = safePath(name);
    // An encrypted entry cannot be read, and a method other than stored or deflate is not one a source zip uses.
    if (path === null || (flags & 1) !== 0 || (method !== 0 && method !== 8)) continue;
    files.push({
      path,
      size,
      read: async () => {
        const nameLen = u16(view, local + 26);
        const extraLen = u16(view, local + 28);
        const start = local + 30 + nameLen + extraLen;
        const data = bytes.subarray(start, start + compressed);
        return method === 0 ? data : inflate(data, Math.min(MAX_INFLATED, size + 1024));
      },
    });
  }
  return files;
}

/**
 * Zips made from a repository hold everything under one folder (`repo-main/…`). When every path shares
 * a first segment and there is more than one file, that segment is taken off so the project starts at
 * its own root.
 */
export function stripCommonRoot<T extends { path: string }>(entries: readonly T[]): T[] {
  if (entries.length < 2) return [...entries];
  const first = entries[0].path.split("/")[0];
  if (!entries.every((e) => e.path.includes("/") && e.path.split("/")[0] === first)) return [...entries];
  return entries.map((e) => ({ ...e, path: e.path.slice(first.length + 1) }));
}
