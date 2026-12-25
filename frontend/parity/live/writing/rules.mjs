// What a writing job is held to: rules on the Markdown it leaves, none of which asks a model.
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

/** The `##` sections of a post by title, each with its whole source; the text before the first is under "". */
export function sections(markdown) {
  const found = new Map([["", []]]);
  let title = "";
  let fence = null;
  for (const line of markdown.split("\n")) {
    const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (mark && !fence) fence = mark;
    else if (mark && line.trim() === fence) fence = null;
    const heading = !fence && !mark && /^## (.+)$/.exec(line);
    if (heading) found.set((title = heading[1].trim()), []);
    found.get(title).push(line);
  }
  return new Map([...found].map(([name, lines]) => [name, lines.join("\n").trim()]));
}

/** The top-level `:::` blocks and code fences of `markdown`, in order: what each is called and all of its source. */
export function blocks(markdown) {
  const found = [];
  let open = null;
  let depth = 0;
  let fence = null;
  for (const line of markdown.split("\n")) {
    const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      open.source.push(line);
      if (line.trim() === fence) {
        fence = null;
        if (depth === 0) open = null;
      }
      continue;
    }
    if (mark) {
      fence = mark;
      if (!open) found.push((open = { name: "code", source: [] }));
      open.source.push(line);
      continue;
    }
    const start = /^:::+\s*([a-z][\w-]*)/.exec(line);
    if (start) {
      if (depth === 0) found.push((open = { name: start[1], source: [] }));
      depth += 1;
    }
    open?.source.push(line);
    if (/^:::+\s*$/.test(line) && depth > 0) {
      depth -= 1;
      if (depth === 0) open = null;
    }
  }
  return found.map(({ name, source }) => ({ name, source: source.join("\n") }));
}

export const named = (markdown, ...names) => blocks(markdown).filter((block) => names.includes(block.name));

/** The files of a code block or a `codebase`: `{ name, code }`, a lone block's name is empty. */
export const files = (source) => [...source.matchAll(/^```\w*([^\n]*)\n([\s\S]*?)^```\s*$/gm)].map(([, head, code]) => ({ name: /filename="([^"]+)"/.exec(head)?.[1] ?? "", code }));

/** The steps of a drawing that plays, whichever block it is. */
export const steps = (source) => source.split("\n").filter((line) => /^@step\b|^:::step\b/.test(line)).length;

const numbers = (text) => new Set((text.match(/\d[\d,_]*(?:\.\d+)?/g) ?? []).map((number) => Number(number.replace(/[,_]/g, ""))));

/** Numbers of `made` that `given` does not hold. */
export const inventedNumbers = (made, given) => {
  const known = numbers(given);
  return [...numbers(made)].filter((number) => !known.has(number));
};

/** The titles of sections that are not as they were, besides those a job was asked to change. */
export function disturbed(before, after, asked) {
  const then = sections(before);
  const now = sections(after);
  const changed = [...then.keys()].filter((title) => !asked.includes(title) && now.get(title) !== then.get(title));
  const added = [...now.keys()].filter((title) => !then.has(title) && !asked.includes(title));
  return [...changed, ...added];
}

/** What is wrong with a summary: it stands under the title and in lists, so it is whole and fits. */
export function summaryProblems(summary, limit = 160) {
  const problems = [];
  if ([...summary].length > limit) problems.push(`the summary has ${[...summary].length} characters, more than ${limit}`);
  if (!/[.!?]$/.test(summary.trim())) problems.push(`the summary does not end with a sentence: “…${summary.slice(-40)}”`);
  return problems;
}

const hasRust = (() => {
  try {
    execFileSync("rustc", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

/** Why a Rust program (one block, or a project with `src/main.rs`) does not build and run, or null. Null as well where there is no compiler. */
export function rustProblem(source) {
  if (!hasRust) return null;
  const given = files(source);
  const main = given.length === 1 ? given[0] : given.find((file) => file.name.endsWith("main.rs"));
  if (!main) return "the project has no main.rs";
  const folder = mkdtempSync(join(tmpdir(), "writing-check-"));
  try {
    for (const file of given) {
      const path = join(folder, file === main ? "src/main.rs" : file.name);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, file.code);
    }
    const program = join(folder, "program");
    execFileSync("rustc", ["--edition=2024", "-A", "warnings", "-o", program, join(folder, "src/main.rs")], { stdio: ["ignore", "ignore", "pipe"], timeout: 60_000 });
    // A model wrote this program: it gets none of the environment, where a key may stand.
    execFileSync(program, { stdio: ["ignore", "ignore", "pipe"], timeout: 20_000, env: {}, cwd: folder });
    return null;
  } catch (error) {
    const said = String(error.stderr ?? "").trim() || error.message;
    return `the program does not build and run: ${said.split("\n").slice(0, 3).join(" ").slice(0, 240)}`;
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
