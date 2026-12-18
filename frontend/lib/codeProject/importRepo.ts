import { ApiRequestError, authed } from "../admin/client";
import type { ImportSource } from "./importRead";
import { listZip, stripCommonRoot } from "./unzip";

/**
 * Keeps one folder of a repository's files and makes its paths relative to it. An address with no folder keeps
 * everything. Nothing outside the folder is returned, so `/tree/main/docs` never offers a file from `src/`.
 */
export function keepFolder<T extends { path: string }>(files: readonly T[], folder: string): T[] {
  const wanted = folder.replace(/^\/+|\/+$/g, "");
  if (!wanted) return [...files];
  const prefix = `${wanted}/`;
  return files.filter((file) => file.path.startsWith(prefix)).map((file) => ({ ...file, path: file.path.slice(prefix.length) }));
}

/** The project name an import offers: the folder's own name when the address named one, else the repository. */
export function repoProjectName(repo: string, folder: string): string {
  const last = folder.split("/").filter(Boolean).pop();
  return last ?? repo;
}

/** A repository's zip as the import reads any zip: the archive's top folder dropped, then only the asked folder kept. */
export function sourceFromRepoZip(bytes: Uint8Array, repo: string, folder: string): ImportSource {
  const files = keepFolder(stripCommonRoot(listZip(bytes)), folder).map((f) => ({ path: f.path, size: f.size, read: f.read }));
  return { name: repoProjectName(repo, folder), files };
}

/** The server decodes nothing the writer sent as a path, so a folder arrives percent-encoded in a header. */
const decodeHeader = (value: string | null): string => {
  try {
    return decodeURIComponent((value ?? "").replace(/\+/g, " "));
  } catch {
    return "";
  }
};

/**
 * Reads a public GitHub repository through the server (`POST /api/admin/import/github-zip`, which names no token and
 * only ever contacts github.com) and returns it like a zip the writer picked. Rejects with a sentence fit to show.
 */
export async function sourceFromGithub(address: string, signal?: AbortSignal): Promise<ImportSource> {
  let response: Response;
  try {
    response = await authed("/api/admin/import/github-zip", { method: "POST", body: JSON.stringify({ address }), signal });
  } catch (error) {
    if (error instanceof ApiRequestError && error.reason) throw new Error(error.reason);
    if (signal?.aborted) throw error;
    throw new Error("The repository could not be fetched. Try again.");
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  const repo = response.headers.get("x-import-name") ?? "project";
  const folder = decodeHeader(response.headers.get("x-import-folder"));
  const source = sourceFromRepoZip(bytes, repo, folder);
  if (source.files.length === 0) throw new Error(folder ? `The folder ${folder} has no files in that repository.` : "That repository has no files.");
  return source;
}
