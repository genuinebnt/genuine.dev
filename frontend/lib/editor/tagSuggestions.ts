/** Which known tags go with a document, judged by the documents most like it. */

export type Tagged = { topic: string; tags: string[] };

/**
 * Tags used beside this document's own tags, or on its topic, most shared first. Nothing is offered while it has neither:
 * a list of every tag in the alphabet's order says nothing about this one.
 */
export function suggestTags(current: Tagged, others: Tagged[], limit: number): string[] {
  const has = new Set(current.tags.map((tag) => tag.toLowerCase()));
  const scores = new Map<string, number>();
  for (const other of others) {
    const shared = other.tags.filter((tag) => has.has(tag.toLowerCase())).length;
    const likeness = shared * 2 + (current.topic && other.topic === current.topic ? 1 : 0);
    if (likeness === 0) continue;
    for (const tag of other.tags) if (!has.has(tag.toLowerCase())) scores.set(tag, (scores.get(tag) ?? 0) + likeness);
  }
  return [...scores].sort(([a, scoreA], [b, scoreB]) => scoreB - scoreA || a.localeCompare(b)).slice(0, limit).map(([tag]) => tag);
}
