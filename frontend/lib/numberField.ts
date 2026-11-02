/** Digits only, so a typed or pasted value can never be a non-number. */
export function digitsOnly(text: string): string {
  return text.replace(/\D/g, "");
}

/** Arrow-key step on a digit string, never below `min`. An empty field starts from `min`. */
export function stepDigits(text: string, delta: number, min: number): string {
  if (text === "") return String(min);
  return String(Math.max(min, Number(text) + delta));
}
