/**
 * The settings on a `:::` block's opening line (`:::chart "p99 latency" ms lower`), read and written one at a time. What a block
 * takes comes from the registry (`render::catalogue`), so a new block's settings reach the panel with nothing edited here.
 */
import registry from "./directives.generated.json";

type Kind = "word" | "number" | "quoted" | "text" | { choice: string[] } | { flag: string };
export type Setting = { name: string; label: string; kind: Kind; required: boolean };
/** What is set: words as written, a flag as `true`. */
export type SettingValues = Record<string, string | true>;

/** Names that need more than a capital letter. The run a trace shows is picked in its own dialog, not typed. */
const LABELS: Record<string, string | null> = {
  better: "Which way is better",
  wide: "As wide as the page",
  open: "Starts open",
  accent: "Tint the icons",
  follow: "How readers go through it",
  "side-by-side": "Side by side",
  hash: null,
};

/** Flags that choose between two ways, neither of which is "off": what each is called. */
export const TWO_WAYS: Record<string, { on: string; off: string }> = {
  follow: { on: "Follow the text", off: "Press play" },
};

/** Settings that mean something only once the block has a line of this kind. */
const NEEDS_LINE: Record<string, RegExp> = { follow: /^\s*@step\b/m };

const OPENING = /^(\s*:{3,}\s*[a-z][a-z-]*)(.*)$/;

const argsOf = (directive: string): Setting[] =>
  (registry.directives.find((entry) => entry.name === directive || entry.aliases.some((alias) => alias === directive))?.args ?? []).map((arg) => {
    const { name, required } = arg;
    return { name, required, kind: arg.kind as Kind, label: LABELS[name] ?? name[0].toUpperCase() + name.slice(1) };
  });

/** The settings of a block, in the order its opening line has them. With its `source`, only those that would change something. */
export const settingsOf = (directive: string, source?: string): Setting[] =>
  argsOf(directive).filter(({ name }) => LABELS[name] !== null && (source === undefined || (NEEDS_LINE[name]?.test(source) ?? true)));

export type Token = { value: string; quoted: boolean; at: number };

/** Words and quoted strings, as `render::directive::Args` splits them. */
export function tokens(line: string): Token[] {
  return [...line.matchAll(/"([^"]*)"?|\S+/g)].map((match) => ({ value: match[1] ?? match[0], quoted: match[0].startsWith('"'), at: match.index }));
}

/** Whether `value` can be written for a setting as it stands. */
function fits(kind: Kind, value: string): boolean {
  if (kind === "word") return /^[^\s"]+$/.test(value);
  if (kind === "number") return /^\d+$/.test(value);
  if (typeof kind === "string") return true;
  return "choice" in kind ? kind.choice.includes(value) : kind.flag === value;
}

/** `rest` is what no setting accounts for: kept, so a change to one setting never drops something else on the line. */
function readLine(args: Setting[], line: string): { values: SettingValues; rest: string[] } {
  const values: SettingValues = {};
  const rest: string[] = [];
  const free = new Set(args);
  for (const token of tokens(line)) {
    const text = [...free].find(({ kind }) => kind === "text");
    if (text) {
      values[text.name] = line.slice(token.at);
      return { values, rest };
    }
    // The listed words come first: `lower` after a title is which way is better, not a unit.
    const candidates = [...free].filter(({ kind }) => (token.quoted ? kind === "quoted" : kind !== "quoted" && fits(kind, token.value)));
    const setting = candidates.find(({ kind }) => typeof kind !== "string") ?? candidates[0];
    if (!setting) rest.push(token.quoted ? `"${token.value}"` : token.value);
    else {
      free.delete(setting);
      values[setting.name] = typeof setting.kind !== "string" && "flag" in setting.kind ? true : token.value;
    }
  }
  return { values, rest };
}

function writeLine(args: Setting[], values: SettingValues, rest: string[]): string {
  const last = args.findLastIndex(({ name }) => values[name]);
  const written = args.flatMap(({ name, kind, required }, index) => {
    const value = values[name];
    // Quoted settings are told apart by their order, so one left empty still holds its place before another.
    if (kind === "quoted") return value || required || index < last ? [`"${value ?? ""}"`] : [];
    if (!value) return [];
    return value === true ? [typeof kind === "object" && "flag" in kind ? kind.flag : name] : [value];
  });
  return [...written, ...rest].map((word) => ` ${word}`).join("");
}

/** What the opening line of `source` sets. */
export function readSettings(directive: string, source: string): SettingValues {
  const line = OPENING.exec(source.split("\n", 1)[0]);
  return line ? readLine(argsOf(directive), line[2].trimStart()).values : {};
}

/** `source` with one setting changed; `null` takes it off. The rest of the block is left as written. */
export function writeSetting(directive: string, source: string, name: string, value: string | true | null): string {
  const [first] = source.split("\n", 1);
  const line = OPENING.exec(first);
  if (!line) return source;
  const args = argsOf(directive);
  const { values, rest } = readLine(args, line[2].trimStart());
  if (value === null || value === "") delete values[name];
  else values[name] = value;
  return line[1] + writeLine(args, values, rest) + source.slice(first.length);
}

/** What was typed, as the opening line can hold it, or `null` when it cannot be used for this setting. */
export function cleanSetting({ kind, required }: Setting, typed: string): string | null {
  const value = kind === "word" ? typed.replace(/[\s"]+/g, "") : typed.replace(/\n/g, " ").replace(/"/g, kind === "quoted" ? "'" : "");
  if (value.trim() === "") return required && (kind === "word" || kind === "number") ? null : "";
  return fits(kind, value) ? value : null;
}
