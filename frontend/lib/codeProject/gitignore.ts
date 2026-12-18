interface Rule {
  readonly pattern: RegExp;
  readonly negate: boolean;
  readonly dirOnly: boolean;
}

function globToRegex(glob: string): string {
  let out = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*" && glob[i + 1] === "*") {
      if (glob[i + 2] === "/") {
        out += "(?:.*/)?";
        i += 2;
      } else {
        out += ".*";
        i += 1;
      }
    } else if (c === "*") out += "[^/]*";
    else if (c === "?") out += "[^/]";
    else out += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return out;
}

/** The rules of one `.gitignore`: comments and blanks dropped, `!` negation, `dir/` directory-only, `/x` and `a/b` anchored to the root. */
export function parseGitignore(text: string): readonly Rule[] {
  const rules: Rule[] = [];
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.replace(/(?<!\\)\s+$/, "");
    if (line === "" || line.startsWith("#")) continue;
    const negate = line.startsWith("!");
    if (negate) line = line.slice(1);
    const dirOnly = line.endsWith("/");
    if (dirOnly) line = line.slice(0, -1);
    const anchored = line.includes("/");
    line = line.replace(/^\//, "");
    if (line === "") continue;
    rules.push({ pattern: new RegExp(`^${anchored ? "" : "(?:.*/)?"}${globToRegex(line)}$`), negate, dirOnly });
  }
  return rules;
}

/** Whether git would ignore `path` (a file, `/`-separated from the root): the last rule that matches it or one of its folders wins. */
export function isIgnored(rules: readonly Rule[], path: string): boolean {
  const parts = path.split("/");
  let ignored = false;
  for (let i = 1; i <= parts.length; i++) {
    const candidate = parts.slice(0, i).join("/");
    const isDir = i < parts.length;
    for (const rule of rules) {
      if (rule.dirOnly && !isDir) continue;
      if (rule.pattern.test(candidate)) ignored = !rule.negate;
    }
    // A folder that is ignored takes everything under it with it, whatever a later rule says about the files.
    if (ignored && isDir) return true;
  }
  return ignored;
}
