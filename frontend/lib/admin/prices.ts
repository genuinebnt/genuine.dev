import { authed, type AiProviderKind } from "./client";

/** Dollars per million tokens. A side that is null has no price here. */
export interface Price {
  input: number | null;
  output: number | null;
}

/** A model in use: what its provider's list says it costs, what it is taken to cost while no list knows it, and what the owner wrote
 * instead (AGENT-PLAN §42). */
export interface PricedModel {
  provider: AiProviderKind;
  model: string;
  listed: Price;
  assumed: Price;
  own: Price;
}

export type PriceSide = keyof Price;

export const PRICE_SIDES: { name: PriceSide; label: string }[] = [
  { name: "input", label: "What it reads" },
  { name: "output", label: "What it writes" },
];

/** The most a million tokens may be said to cost. The server's. */
const HIGHEST = 10_000;

export const adminModelPrices = async (): Promise<PricedModel[]> => (await authed("/api/admin/ai/prices")).json();

export const adminPutModelPrice = ({ provider, model, own }: PricedModel) =>
  authed("/api/admin/ai/prices", { method: "PUT", body: JSON.stringify({ provider, model, price: own }) });

export type ReadPrice = { ok: true; value: number | null } | { ok: false; problem: string };

/** What a price field holds: blank is the list price, dollars with or without cents are a price, anything else says why not. */
export function readPrice(text: string): ReadPrice {
  const typed = text.trim().replace(/^\$\s*/, "");
  if (typed === "") return { ok: true, value: null };
  // A comma before one or two last digits is a decimal comma ("0,30"); any other one groups thousands.
  const plain = typed.replace(/,(?=\d{1,2}$)/, ".").replaceAll(",", "");
  const value = /^(\d+\.?\d*|\.\d+)$/.test(plain) ? Number(plain) : NaN;
  return value <= HIGHEST ? { ok: true, value } : { ok: false, problem: `A price is a number of dollars from 0 to ${HIGHEST.toLocaleString("en")}, or blank.` };
}

export const priceText = (dollars: number | null): string => (dollars === null ? "" : dollars.toLocaleString("en", { maximumFractionDigits: 6 }));

/** What a side counts with while its field is blank. */
export const usualPrice = ({ listed, assumed }: PricedModel, side: PriceSide): number | null => listed[side] ?? assumed[side];

/** How far the price can be trusted: known, taken from the dearest model of its kind, or not there at all. */
export function priceStanding(row: PricedModel): "known" | "assumed" | "missing" {
  if (PRICE_SIDES.some(({ name }) => (row.own[name] ?? usualPrice(row, name)) === null)) return "missing";
  return PRICE_SIDES.some(({ name }) => (row.own[name] ?? row.listed[name]) === null) ? "assumed" : "known";
}
