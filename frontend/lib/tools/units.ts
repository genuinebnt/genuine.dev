/**
 * Unit conversion for "5 km to mi", "100 f in c", "1.5 gb to mb". Every unit belongs
 * to one dimension and carries its factor to that dimension's base unit; a
 * conversion across dimensions is refused rather than guessed.
 */

import { groupedNumber, plainNumber, type ToolResult } from "./types";

type Dimension = "length" | "mass" | "temperature" | "data" | "time" | "speed" | "volume" | "area";

type Unit = {
  symbol: string;
  names: string[];
  dimension: Dimension;
  /** Multiply by this to reach the dimension's base unit. Unused for temperature. */
  factor: number;
};

const unit = (dimension: Dimension, symbol: string, factor: number, ...names: string[]): Unit => ({ dimension, symbol, factor, names: [symbol, ...names] });

const KIB = 1024;

const UNITS: Unit[] = [
  // length, base: metre
  unit("length", "mm", 0.001, "millimeter", "millimeters", "millimetre", "millimetres"),
  unit("length", "cm", 0.01, "centimeter", "centimeters", "centimetre", "centimetres"),
  unit("length", "m", 1, "meter", "meters", "metre", "metres"),
  unit("length", "km", 1000, "kilometer", "kilometers", "kilometre", "kilometres"),
  unit("length", "in", 0.0254, "inch", "inches", '"'),
  unit("length", "ft", 0.3048, "foot", "feet", "'"),
  unit("length", "yd", 0.9144, "yard", "yards"),
  unit("length", "mi", 1609.344, "mile", "miles"),
  unit("length", "nmi", 1852, "nautical mile", "nautical miles"),
  unit("length", "µm", 1e-6, "um", "micron", "microns", "micrometer", "micrometers"),
  unit("length", "nm", 1e-9, "nanometer", "nanometers", "nanometre", "nanometres"),
  // mass, base: gram
  unit("mass", "mg", 0.001, "milligram", "milligrams"),
  unit("mass", "g", 1, "gram", "grams"),
  unit("mass", "kg", 1000, "kilogram", "kilograms", "kilo", "kilos"),
  unit("mass", "t", 1e6, "tonne", "tonnes", "metric ton", "metric tons"),
  unit("mass", "oz", 28.349523125, "ounce", "ounces"),
  unit("mass", "lb", 453.59237, "lbs", "pound", "pounds"),
  unit("mass", "st", 6350.29318, "stone"),
  // data, base: byte. Decimal prefixes are 1000, "ib" prefixes 1024.
  unit("data", "bit", 1 / 8, "bits"),
  unit("data", "B", 1, "b", "byte", "bytes"),
  unit("data", "kB", 1e3, "kb", "kilobyte", "kilobytes"),
  unit("data", "MB", 1e6, "mb", "megabyte", "megabytes"),
  unit("data", "GB", 1e9, "gb", "gigabyte", "gigabytes"),
  unit("data", "TB", 1e12, "tb", "terabyte", "terabytes"),
  unit("data", "PB", 1e15, "pb", "petabyte", "petabytes"),
  unit("data", "KiB", KIB, "kib", "kibibyte", "kibibytes"),
  unit("data", "MiB", KIB ** 2, "mib", "mebibyte", "mebibytes"),
  unit("data", "GiB", KIB ** 3, "gib", "gibibyte", "gibibytes"),
  unit("data", "TiB", KIB ** 4, "tib", "tebibyte", "tebibytes"),
  unit("data", "kbit", 125, "kbits", "kilobit", "kilobits"),
  unit("data", "Mbit", 125e3, "mbit", "mbits", "megabit", "megabits"),
  unit("data", "Gbit", 125e6, "gbit", "gbits", "gigabit", "gigabits"),
  // time, base: second
  unit("time", "ns", 1e-9, "nanosecond", "nanoseconds"),
  unit("time", "µs", 1e-6, "us", "microsecond", "microseconds"),
  unit("time", "ms", 0.001, "millisecond", "milliseconds"),
  unit("time", "s", 1, "sec", "secs", "second", "seconds"),
  unit("time", "min", 60, "mins", "minute", "minutes"),
  unit("time", "h", 3600, "hr", "hrs", "hour", "hours"),
  unit("time", "d", 86400, "day", "days"),
  unit("time", "wk", 604800, "w", "week", "weeks"),
  unit("time", "mo", 2629800, "month", "months"),
  unit("time", "yr", 31557600, "y", "year", "years"),
  // speed, base: metre per second
  unit("speed", "m/s", 1, "mps", "meters per second", "metres per second"),
  unit("speed", "km/h", 1 / 3.6, "kph", "kmh", "kmph", "kilometers per hour", "kilometres per hour"),
  unit("speed", "mph", 0.44704, "miles per hour"),
  unit("speed", "kn", 1852 / 3600, "kt", "kts", "knot", "knots"),
  unit("speed", "ft/s", 0.3048, "fps"),
  // volume, base: litre (US customary)
  unit("volume", "ml", 0.001, "milliliter", "milliliters", "millilitre", "millilitres"),
  unit("volume", "l", 1, "liter", "liters", "litre", "litres"),
  unit("volume", "tsp", 0.00492892159375, "teaspoon", "teaspoons"),
  unit("volume", "tbsp", 0.01478676478125, "tablespoon", "tablespoons"),
  unit("volume", "fl oz", 0.0295735295625, "floz", "fluid ounce", "fluid ounces"),
  unit("volume", "cup", 0.2365882365, "cups"),
  unit("volume", "pt", 0.473176473, "pint", "pints"),
  unit("volume", "qt", 0.946352946, "quart", "quarts"),
  unit("volume", "gal", 3.785411784, "gallon", "gallons"),
  // area, base: square metre
  unit("area", "m²", 1, "sqm", "m2", "square meter", "square meters", "square metre", "square metres"),
  unit("area", "km²", 1e6, "sqkm", "km2", "square kilometer", "square kilometers"),
  unit("area", "ha", 1e4, "hectare", "hectares"),
  unit("area", "ft²", 0.09290304, "sqft", "ft2", "square foot", "square feet"),
  unit("area", "ac", 4046.8564224, "acre", "acres"),
  unit("area", "mi²", 2589988.110336, "sqmi", "mi2", "square mile", "square miles"),
];

type TemperatureScale = { symbol: string; names: string[]; toKelvin: (v: number) => number; fromKelvin: (k: number) => number };

const TEMPERATURES: TemperatureScale[] = [
  { symbol: "°C", names: ["c", "°c", "celsius", "centigrade", "deg c", "degrees c", "degrees celsius"], toKelvin: (v) => v + 273.15, fromKelvin: (k) => k - 273.15 },
  { symbol: "°F", names: ["f", "°f", "fahrenheit", "deg f", "degrees f", "degrees fahrenheit"], toKelvin: (v) => ((v - 32) * 5) / 9 + 273.15, fromKelvin: (k) => ((k - 273.15) * 9) / 5 + 32 },
  { symbol: "K", names: ["k", "kelvin"], toKelvin: (v) => v, fromKelvin: (k) => k },
];

/** What a bare "5 km" is also shown in, per dimension. */
const ALSO_SHOWN: Record<Dimension, string[]> = {
  length: ["m", "ft", "mi", "km", "in"],
  mass: ["kg", "lb", "g", "oz"],
  temperature: ["°C", "°F", "K"],
  data: ["MB", "MiB", "GB", "GiB", "kB"],
  time: ["s", "min", "h", "d"],
  speed: ["km/h", "mph", "m/s", "kn"],
  volume: ["l", "ml", "gal", "cup"],
  area: ["m²", "ft²", "ha", "ac"],
};

// Data units differ only by case ("mb" bits vs "MB" bytes would be a trap), so names are matched lower-cased.
// A name claimed by two units goes to the first listed.
const BY_NAME = new Map<string, Unit>();
for (const candidate of UNITS) for (const name of candidate.names) if (!BY_NAME.has(name.toLowerCase())) BY_NAME.set(name.toLowerCase(), candidate);

const TEMPERATURE_BY_NAME = new Map<string, TemperatureScale>();
for (const scale of TEMPERATURES) for (const name of scale.names) TEMPERATURE_BY_NAME.set(name, scale);

type Resolved = { kind: "unit"; unit: Unit } | { kind: "temperature"; scale: TemperatureScale };

function resolve(name: string): Resolved | null {
  const key = name.trim().toLowerCase().replace(/\s+/g, " ");
  const scale = TEMPERATURE_BY_NAME.get(key);
  if (scale) return { kind: "temperature", scale };
  const found = BY_NAME.get(key);
  return found ? { kind: "unit", unit: found } : null;
}

function symbolOf(resolved: Resolved): string {
  return resolved.kind === "unit" ? resolved.unit.symbol : resolved.scale.symbol;
}

function dimensionOf(resolved: Resolved): Dimension {
  return resolved.kind === "unit" ? resolved.unit.dimension : "temperature";
}

function convert(value: number, from: Resolved, to: Resolved): number {
  if (from.kind === "temperature" && to.kind === "temperature") return to.scale.fromKelvin(from.scale.toKelvin(value));
  if (from.kind === "unit" && to.kind === "unit") return (value * from.unit.factor) / to.unit.factor;
  throw new Error("units of different kinds");
}

function bySymbol(symbol: string): Resolved {
  const scale = TEMPERATURES.find((s) => s.symbol === symbol);
  if (scale) return { kind: "temperature", scale };
  return { kind: "unit", unit: UNITS.find((u) => u.symbol === symbol)! };
}

const NUMBER = String.raw`[-+]?(?:\d[\d_,]*\.?\d*|\.\d+)(?:e[-+]?\d+)?`;
const WITH_TARGET = new RegExp(String.raw`^(${NUMBER})\s*([^\d\s][^\d]*?)\s+(?:to|in|into|as|->|→)\s+(.+)$`, "i");
const BARE = new RegExp(String.raw`^(${NUMBER})\s*([^\d\s][^\d]*?)$`, "i");

function parseNumber(text: string): number {
  return Number(text.replace(/[_,]/g, ""));
}

function line(value: number, from: Resolved, fromValue: number, to: Resolved): ToolResult {
  const answer = `${groupedNumber(value)} ${symbolOf(to)}`;
  return {
    id: `convert:${symbolOf(to)}`,
    kind: "convert",
    title: answer,
    sub: `${groupedNumber(fromValue)} ${symbolOf(from)} → ${symbolOf(to)}`,
    copy: `${plainNumber(value)} ${symbolOf(to)}`,
  };
}

/** "5 km to mi" gives one answer; a bare "5 km" gives the same quantity in the dimension's usual units. */
export function recogniseUnits(raw: string): ToolResult[] | null {
  const text = raw.trim();
  const targeted = WITH_TARGET.exec(text);
  if (targeted) {
    const value = parseNumber(targeted[1]);
    const from = resolve(targeted[2]);
    const to = resolve(targeted[3]);
    if (!from || !to || Number.isNaN(value) || dimensionOf(from) !== dimensionOf(to)) return null;
    const result = line(convert(value, from, to), from, value, to);
    const others = ALSO_SHOWN[dimensionOf(from)]
      .filter((symbol) => symbol !== symbolOf(to) && symbol !== symbolOf(from))
      .slice(0, 4)
      .map((symbol): [string, string] => [symbol, groupedNumber(convert(value, from, bySymbol(symbol)))]);
    return [{ ...result, facts: others }];
  }
  const bare = BARE.exec(text);
  if (!bare) return null;
  const value = parseNumber(bare[1]);
  const from = resolve(bare[2]);
  if (!from || Number.isNaN(value)) return null;
  const results = ALSO_SHOWN[dimensionOf(from)]
    .filter((symbol) => symbol !== symbolOf(from))
    .slice(0, 4)
    .map((symbol) => line(convert(value, from, bySymbol(symbol)), from, value, bySymbol(symbol)));
  return results.length > 0 ? results : null;
}
