/** Which model answered, said under an answer while the owner has the site choose: the one, or the light one and the one that took over. */
export function answeredBy(models: readonly string[]): string | null {
  const [first, ...later] = models;
  if (!first) return null;
  const last = later.at(-1);
  return last ? `${first} started, ${last} took over` : `Answered by ${first}`;
}
