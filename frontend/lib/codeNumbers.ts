/**
 * What a number written for a machine is worth: `1 << 20`, `0x7FFFFFFF`, `4294967296`. Pointing at one in a code block says its plain
 * value; a number a reader can take in at a glance is left alone.
 */

/** A shift or a hexadecimal under this is quick enough to work out. */
const QUIET_UNDER = BigInt(100);
/** A plain number needs this many digits before it is hard to read. */
const LONG_DIGITS = 7;
/** Longer than a 64-bit number, digits are a hash or a key and not a value. */
const MOST_HEX_DIGITS = 16;
const MOST_DIGITS = 20;
const MOST_SHIFT = 127;

const SUFFIX = "(?:_?(?:[iu](?:8|16|32|64|128|size)|[uUlLn]{1,3}))?";
const HEX = `0[xX][0-9a-fA-F_]+?${SUFFIX}`;
const BINARY = `0[bB][01_]+${SUFFIX}`;
const DECIMAL = `\\d[\\d_]*${SUFFIX}`;
const NUMBER = `(?:${HEX}|${BINARY}|${DECIMAL})`;
const EDGE_BEFORE = "(?<![\\w.$#-])";
const EDGE_AFTER = "(?![\\w#]|\\.\\d|-\\w)";
/** A shift binds looser than the sums around it, so one with a sum on either side is worth something else. */
const SHIFT = `(?<!(?:[-+*%]|[^/]/)\\s*)${EDGE_BEFORE}(${NUMBER})\\s*<<\\s*(${DECIMAL})${EDGE_AFTER}(?!\\s*[-+*/%])`;
const WRITTEN = new RegExp(`${SHIFT}|${EDGE_BEFORE}(${NUMBER})${EDGE_AFTER}`, "g");

/** A number in a line of code: where it is written, its value with the thousands apart, and what that value is known as. */
export type CodeNumber = { start: number; end: number; value: string; note: string };

const TWO = BigInt(2);
const ONE = BigInt(1);
const LIMITS = new Map(
  [8, 16, 32, 64, 128].flatMap((bits) => [
    [TWO ** BigInt(bits) - ONE, `the largest u${bits}`] as const,
    [TWO ** BigInt(bits - 1) - ONE, `the largest i${bits}`] as const,
  ]),
);
const SIZES = ["bytes", "KiB", "MiB", "GiB", "TiB", "PiB", "EiB"];

function digitsOf(written: string): string {
  return written.replace(/_/g, "").replace(new RegExp(`(?<=[0-9a-fA-F])${SUFFIX}$`), "");
}

function valueOf(written: string): bigint {
  return BigInt(/^0[xb]/i.test(written) ? digitsOf(written).toLowerCase() : digitsOf(written));
}

const raised = (power: number) => [...String(power)].map((digit) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(digit)]).join("");

/** The power of two `value` is, or `null`. */
function powerOfTwo(value: bigint): number | null {
  return value > 0 && (value & (value - ONE)) === BigInt(0) ? value.toString(2).length - 1 : null;
}

/** "4 GiB" for a value that is a round number of them. */
function asSize(value: bigint): string | null {
  let left = value;
  let unit = 0;
  while (unit < SIZES.length - 1 && left % BigInt(1024) === BigInt(0)) {
    left /= BigInt(1024);
    unit += 1;
  }
  return unit > 0 && left < BigInt(1024) ? `${left} ${SIZES[unit]}` : null;
}

function noteOf(value: bigint): string {
  const limit = LIMITS.get(value);
  if (limit) return limit;
  const power = powerOfTwo(value);
  const below = powerOfTwo(value + ONE);
  if (below !== null) return `2${raised(below)} − 1`;
  return [power === null ? null : `2${raised(power)}`, asSize(value)].filter(Boolean).join(", ");
}

/** The numbers in `line` that are worth saying in plain figures. */
export function numbersIn(line: string): CodeNumber[] {
  return [...line.matchAll(WRITTEN)].flatMap((match) => {
    const [text, base, by, alone] = match;
    const value = worth(base, by, alone);
    return value === null ? [] : [{ start: match.index, end: match.index + text.length, value: value.toLocaleString("en-US"), note: noteOf(value) }];
  });
}

function worth(base: string | undefined, by: string | undefined, alone: string | undefined): bigint | null {
  if (base !== undefined && by !== undefined) {
    const places = Number(digitsOf(by));
    if (places > MOST_SHIFT) return null;
    const value = valueOf(base) << BigInt(places);
    return value < QUIET_UNDER ? null : value;
  }
  if (alone === undefined) return null;
  const digits = digitsOf(alone);
  if (/^0[xb]/i.test(digits)) {
    const value = valueOf(alone);
    return value < QUIET_UNDER || (/^0x/i.test(digits) && digits.length - 2 > MOST_HEX_DIGITS) ? null : value;
  }
  return digits.length < LONG_DIGITS || digits.length > MOST_DIGITS || digits.startsWith("0") ? null : BigInt(digits);
}
