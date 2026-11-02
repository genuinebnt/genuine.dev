/** Number bases: "255 to hex", "0b1010 to dec", or a bare "0xff" shown in all three. */

import type { ToolResult } from "./types";

const RADIX: Record<string, { radix: number; name: string; prefix: string }> = {
  hex: { radix: 16, name: "hex", prefix: "0x" },
  hexadecimal: { radix: 16, name: "hex", prefix: "0x" },
  bin: { radix: 2, name: "binary", prefix: "0b" },
  binary: { radix: 2, name: "binary", prefix: "0b" },
  oct: { radix: 8, name: "octal", prefix: "0o" },
  octal: { radix: 8, name: "octal", prefix: "0o" },
  dec: { radix: 10, name: "decimal", prefix: "" },
  decimal: { radix: 10, name: "decimal", prefix: "" },
};

const LITERAL = String.raw`0x[0-9a-f_]+|0b[01_]+|0o[0-7_]+|\d[\d_]*`;

function parseLiteral(text: string): bigint | null {
  const clean = text.replace(/_/g, "").toLowerCase();
  const prefixed = /^0([xbo])(.+)$/.exec(clean);
  const radix = prefixed ? { x: 16, b: 2, o: 8 }[prefixed[1] as "x" | "b" | "o"] : 10;
  const digits = prefixed ? prefixed[2] : clean;
  const valid = { 16: /^[0-9a-f]+$/, 2: /^[01]+$/, 8: /^[0-7]+$/, 10: /^\d+$/ }[radix];
  if (!valid?.test(digits)) return null;
  return BigInt(prefixed ? clean : digits);
}

function inRadix(value: bigint, radix: number): string {
  return value.toString(radix);
}

/** Groups binary into nibbles so a long number can be read by eye. */
function nibbles(binary: string): string {
  return binary.replace(/\B(?=(\d{4})+(?!\d))/g, " ");
}

function describe(value: bigint, asked: keyof typeof RADIX | null, source: string): ToolResult {
  const hex = `0x${inRadix(value, 16)}`;
  const bin = `0b${inRadix(value, 2)}`;
  const oct = `0o${inRadix(value, 8)}`;
  const dec = inRadix(value, 10);
  const shown = { hex, bin, oct, dec };
  const target = asked ? RADIX[asked] : null;
  const key = target ? ({ 16: "hex", 2: "bin", 8: "oct", 10: "dec" } as const)[target.radix as 16 | 2 | 8 | 10] : "dec";
  return {
    id: "base:convert",
    kind: "base",
    title: key === "bin" ? `${bin.slice(0, 2)}${nibbles(bin.slice(2))}` : shown[key],
    sub: target ? `${source} in ${target.name}` : `${source} in every base`,
    copy: shown[key],
    facts: [
      ["Decimal", dec],
      ["Hex", hex],
      ["Binary", `${bin.slice(0, 2)}${nibbles(bin.slice(2))}`],
      ["Octal", oct],
    ],
  };
}

export function recogniseBases(raw: string): ToolResult[] | null {
  const text = raw.trim().toLowerCase();
  const asked = new RegExp(`^(${LITERAL})\\s*(?:to|in|as|into|->|→)\\s*(hexadecimal|hex|binary|bin|octal|oct|decimal|dec)$`).exec(text);
  if (asked) {
    const value = parseLiteral(asked[1]);
    return value === null ? null : [describe(value, asked[2], asked[1])];
  }
  // A literal that names its base is unambiguous on its own; a bare "255" is not worth an answer.
  const prefixed = /^0[xbo][0-9a-f_]+$/.exec(text);
  const value = prefixed ? parseLiteral(text) : null;
  return value === null ? null : [describe(value, null, text)];
}
