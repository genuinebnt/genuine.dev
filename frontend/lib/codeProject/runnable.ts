import type { CodeFile, CodeProject } from "./model";

/**
 * Fence tokens the sandbox runs. Mirrors `Language::from_fence_token` in the runner crate; a
 * language added there needs its token here, or the editor offers no Run for it.
 */
const RUNNABLE_TOKENS = new Set(["rust", "rs", "python", "py", "python3", "javascript", "js", "node", "mjs", "go", "golang", "shell", "sh", "bash"]);

/** The language token the server resolves for a file: its fence token, else the one its extension implies. */
const TOKEN_BY_EXTENSION: Record<string, string> = { rs: "rust", py: "python", js: "javascript", mjs: "javascript", go: "go", sh: "bash" };

/** Whether the sandbox can run this file as a project's entry. */
export function canRunFile(file: Pick<CodeFile, "path" | "language">): boolean {
  const token = file.language.trim().toLowerCase();
  if (token) return RUNNABLE_TOKENS.has(token);
  const dot = file.path.lastIndexOf(".");
  const implied = dot < 0 ? undefined : TOKEN_BY_EXTENSION[file.path.slice(dot + 1).toLowerCase()];
  return implied !== undefined;
}

/** The file Run should start from when a reader's switch is turned on: the open one, else the first that can run. */
export function suggestedEntry(project: CodeProject, activePath: string | null): string | null {
  const active = project.files.find((file) => file.path === activePath);
  if (active && canRunFile(active)) return active.path;
  return project.files.find(canRunFile)?.path ?? null;
}

/** Why Run is unavailable, or null when the project can offer it. */
export function runBlocker(project: CodeProject): string | null {
  if (!project.files.some(canRunFile)) return "Run needs a Rust, Python, JavaScript, Go or Shell file. Other files are shown, never run.";
  return null;
}
