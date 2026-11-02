/**
 * Page state that lives in the query string, so a copied link reproduces the view and Back
 * returns to it. A value that doesn't parse is ignored, never an error: the page shows its default.
 */

/** Reads `key`, or `fallback` when it is missing or `parse` rejects it. */
export function readParam<T>(search: URLSearchParams, key: string, parse: (raw: string) => T | undefined, fallback: T): T {
  const raw = search.get(key);
  if (raw === null) return fallback;
  return parse(raw) ?? fallback;
}

/** The query with `key` set to `value`, or removed when it equals the default so URLs stay short. */
export function withParam(search: URLSearchParams, key: string, value: string, fallback: string): URLSearchParams {
  const next = new URLSearchParams(search);
  if (value === fallback || value === "") next.delete(key);
  else next.set(key, value);
  return next;
}

/** A parser that accepts only the listed values. */
export function oneOf<T extends string>(allowed: readonly T[]): (raw: string) => T | undefined {
  return (raw) => allowed.find((value) => value === raw);
}
