/**
 * What the ⌘K palette's utilities hand back. Every recogniser in this folder is a pure
 * function of the typed text and a `ToolEnv`, so nothing here reads the clock, the
 * browser or the network on its own.
 */

export type ToolKind = "calc" | "convert" | "date" | "zone" | "base" | "colour" | "text" | "encode";

export type ToolResult = {
  id: string;
  kind: ToolKind;
  /** The answer, as the row shows it. */
  title: string;
  /** How the input was read, under the answer. */
  sub: string;
  /** What ↵ puts on the clipboard. */
  copy: string;
  /** Other forms of the same answer, listed in the preview. */
  facts?: [label: string, value: string][];
  /** A CSS colour drawn beside the answer. */
  swatch?: string;
};

/** The outside world, passed in so tests can fix it. */
export type ToolEnv = {
  now: Date;
  /** IANA name of the reader's zone, e.g. `Europe/London`. */
  timeZone: string;
  uuid: () => string;
};

/** A recogniser answers `null` when the text is not its kind of question. */
export type Recogniser = (raw: string, env: ToolEnv) => ToolResult[] | null;

/** Numbers as people write them: up to 12 significant digits, no trailing noise. */
export function plainNumber(value: number): string {
  if (!Number.isFinite(value)) return String(value);
  const rounded = Number(value.toPrecision(12));
  if (Object.is(rounded, -0)) return "0";
  const abs = Math.abs(rounded);
  if (abs !== 0 && (abs >= 1e15 || abs < 1e-9)) return rounded.toExponential().replace("e+", "e");
  return rounded.toString();
}

/** `plainNumber` with thousands separators in the integer part, for reading. */
export function groupedNumber(value: number): string {
  const plain = plainNumber(value);
  if (plain.includes("e")) return plain;
  const [whole, fraction] = plain.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return fraction ? `${grouped}.${fraction}` : grouped;
}
