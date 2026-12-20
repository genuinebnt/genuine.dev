/** How many fields differ between what is saved and what is typed: the "2 changes" in the save bar (M223). */
export function countChanges<T extends object>(saved: T, draft: T): number {
  const keys = new Set([...Object.keys(saved), ...Object.keys(draft)]) as Set<keyof T>;
  let changes = 0;
  for (const key of keys) if (JSON.stringify(saved[key]) !== JSON.stringify(draft[key])) changes += 1;
  return changes;
}

/** Whether one field differs, for its "changed" dot and Reset button (M219). */
export function isChanged<T extends object, K extends keyof T>(saved: T, draft: T, key: K): boolean {
  return JSON.stringify(saved[key]) !== JSON.stringify(draft[key]);
}

/** The save bar's count: "1 change", "2 changes". */
export function changesText(changes: number): string {
  return `${changes} ${changes === 1 ? "change" : "changes"}`;
}

/** What the pass/fail of a Test reads as beside its button: "OK · 412 ms", "Failed · sender" (M220). */
export function testResultText(result: { ok: true; ms: number } | { ok: false; reason: string }): string {
  return result.ok ? `OK · ${result.ms} ms` : `Failed · ${result.reason}`;
}

/** For a list of records: one change per record added, removed or edited (by value), counted by its key. */
export function countListChanges<T>(saved: T[], draft: T[], keyOf: (item: T) => string): number {
  const before = new Map(saved.map((item) => [keyOf(item), JSON.stringify(item)]));
  const after = new Map(draft.map((item) => [keyOf(item), JSON.stringify(item)]));
  let changes = 0;
  for (const [key, value] of after) if (before.get(key) !== value) changes += 1;
  for (const key of before.keys()) if (!after.has(key)) changes += 1;
  return changes;
}
