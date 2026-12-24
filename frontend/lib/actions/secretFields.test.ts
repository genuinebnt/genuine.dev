import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "../..");

/** Every `<input>` and `<textarea>` the site draws, as it is written. */
function writtenFields(): { file: string; tag: string }[] {
  return ["app", "components"].flatMap((dir) =>
    readdirSync(join(ROOT, dir), { recursive: true, encoding: "utf8" })
      .filter((name) => name.endsWith(".tsx") && !name.includes(".test."))
      .flatMap((name) => {
        const text = readFileSync(join(ROOT, dir, name), "utf8");
        return [...text.matchAll(/<(?:input|textarea)\b/g)].map(({ index }) => ({ file: name, tag: tagAt(text, index) }));
      }),
  );
}

/** The tag that starts at `from`: up to its own `>`, not one inside a handler. */
function tagAt(text: string, from: number): string {
  let depth = 0;
  for (let at = from; at < text.length; at++) {
    if (text[at] === "{") depth++;
    else if (text[at] === "}") depth--;
    else if (text[at] === ">" && depth === 0) return text.slice(from, at + 1);
  }
  return text.slice(from);
}

/** What the assistant goes by to know a secret field (`nativeControl`): the field's kind, not whether it is shown as dots right now. */
const MARKED = /fieldProps\("(?:password|secret)"/;
/** Words on a field that say it holds one: its type, its name, what it shows as an example. */
const SOUNDS_SECRET = /type=(?:"password"|\{[^}]*"password")|(?:id|aria-label|placeholder|name)=(?:"|\{`)[^"`]*(?:password|passphrase|secret|token|api.?key|private.?key|sk-)/i;

describe("the fields the assistant must never read or fill in", () => {
  it("are all marked, in every form of the site", () => {
    const secret = writtenFields().filter(({ tag }) => SOUNDS_SECRET.test(tag));
    expect(secret.length).toBeGreaterThan(5);
    expect(secret.filter(({ tag }) => !MARKED.test(tag))).toEqual([]);
  });
});
