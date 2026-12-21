/** "Open in GitHub": where a project's files live, validated the way the renderer validates it (`codebase.rs`). */

const NAME = /^[A-Za-z0-9._-]{1,100}$/;

/** Why `owner/name` is refused, or `null`. */
export function repoProblem(repo: string): string | null {
  const [owner, name, ...rest] = repo.split("/");
  const fine = (part: string | undefined) => part !== undefined && NAME.test(part) && part !== "." && part !== "..";
  return fine(owner) && fine(name) && rest.length === 0 ? null : "must look like owner/name";
}

/** Why a folder inside the repository is refused, or `null`. */
export function repoPathProblem(path: string): string | null {
  if (path.length === 0 || path.length > 120 || path.startsWith("/") || !/^[A-Za-z0-9._/-]+$/.test(path)) return "must be a relative folder such as src/demo";
  return path.split("/").some((part) => part === "" || part === "." || part === "..") ? "has an empty, `.` or `..` part" : null;
}

/**
 * The address of `file` on GitHub, optionally at a line range; `HEAD` follows the repository's default branch.
 * `null` when the block names no repository.
 */
export function githubUrl(repo: string | null | undefined, folder: string | null | undefined, file: string, lines?: readonly [number, number]): string | null {
  if (!repo || repoProblem(repo) !== null) return null;
  const base = `https://github.com/${repo}/blob/HEAD/${folder && repoPathProblem(folder) === null ? `${folder}/` : ""}${file}`;
  if (!lines) return base;
  return lines[0] === lines[1] ? `${base}#L${lines[0]}` : `${base}#L${lines[0]}-L${lines[1]}`;
}
