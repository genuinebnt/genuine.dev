import type { Frame, ToolCall } from "./wire";

/**
 * The calls one answer of the model is writing, as raw JSON that grows. Only something to look at: what is done with a call
 * is decided once it is whole and the server has checked it.
 */
export type Composing = {
  /** Counts the answers that wrote a call, so the first call of one is not taken for the first call of the last. */
  answer: number;
  /** The model is still writing this answer. */
  open: boolean;
  /** By the call's place in the answer; calls that propose nothing are not sent, so there can be gaps. */
  calls: Record<number, { tool: string; json: string }>;
};

export function compose(before: Composing | undefined, frame: Extract<Frame, { t: "composing" }>): Composing {
  const same = before?.open ? before : { answer: (before?.answer ?? 0) + 1, open: true, calls: {} };
  const json = frame.first ? frame.json : (same.calls[frame.call]?.json ?? "") + frame.json;
  return { ...same, calls: { ...same.calls, [frame.call]: { tool: frame.tool, json } } };
}

/** A string argument read so far; `whole` once its closing quote has come. */
export type Partial = { text: string; whole: boolean };

const ESCAPES: Record<string, string> = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f" };

/**
 * The string fields of a JSON object that may still be growing. Other values are skipped, and an escape cut in half is left for
 * the next piece, so the text only ever grows.
 */
export function partialStrings(json: string): Record<string, Partial> {
  const fields: Record<string, Partial> = {};
  let at = json.indexOf("{") + 1;
  if (at === 0) return fields;

  const readString = (): Partial => {
    let text = "";
    at += 1;
    while (at < json.length) {
      const char = json[at];
      if (char === '"') {
        at += 1;
        return { text, whole: true };
      }
      if (char !== "\\") {
        text += char;
        at += 1;
        continue;
      }
      const code = json[at + 1];
      if (code === undefined) break;
      if (code === "u") {
        const hex = json.slice(at + 2, at + 6);
        if (hex.length < 4) break;
        text += String.fromCharCode(Number.parseInt(hex, 16));
        at += 6;
      } else {
        text += ESCAPES[code] ?? code;
        at += 2;
      }
    }
    at = json.length;
    return { text, whole: false };
  };

  let depth = 0;
  let key: string | null = null;
  while (at < json.length) {
    const char = json[at];
    if (char === '"') {
      const read = readString();
      if (depth > 0) continue;
      if (key === null) {
        if (!read.whole) break;
        key = read.text;
      } else {
        fields[key] = read;
      }
      continue;
    }
    if (char === "{" || char === "[") depth += 1;
    else if (char === "}" || char === "]") depth -= 1;
    else if (char === "," && depth === 0) key = null;
    at += 1;
  }
  return fields;
}

/** The call being written now as far as it can be named, and how many words of it there are. */
export function composingCall(composing: Composing): { call: ToolCall; words: number } | null {
  const last = Object.values(composing.calls).at(-1);
  if (!last) return null;
  const strings = partialStrings(last.json);
  const args = Object.fromEntries(Object.entries(strings).flatMap(([name, value]) => (value.whole ? [[name, value.text]] : [])));
  const newest = Object.values(strings).at(-1)?.text ?? "";
  return { call: { id: "composing", tool: last.tool, args }, words: newest.split(/\s+/).filter(Boolean).length };
}
