import { plural } from "../plural";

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
  return plural(changes, "change");
}

/** The save bar's words: the count, and how many of the changes the assistant typed in, which wait for the owner's Save like any other. */
export function unsavedText(changes: number, byAssistant: number): string {
  if (byAssistant === 0) return changesText(changes);
  const whose = byAssistant >= changes ? "filled in by the assistant" : `${byAssistant} filled in by the assistant`;
  return `${changesText(changes)}, ${whose}. Nothing is saved yet.`;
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

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The draft to show when the saved value changed under an open form (the assistant made a change): what the owner has typed
 * stays, everything else follows the new value. A record is taken field by field; anything else, a list too, as a whole.
 */
export function rebaseDraft<T>(saved: T, draft: T, fresh: T): T {
  const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
  if (!record(saved) || !record(draft) || !record(fresh)) return same(saved, draft) ? fresh : draft;
  const next: Record<string, unknown> = { ...fresh };
  for (const key of new Set([...Object.keys(saved), ...Object.keys(draft)])) if (!same(saved[key], draft[key])) next[key] = draft[key];
  return next as T;
}

/** {@link countChanges} for a form of several records saved together: the fields of each. */
export function countPartChanges<T extends { [part: string]: object }>(saved: T, draft: T): number {
  return Object.keys(saved).reduce((changes, part) => changes + countChanges(saved[part], draft[part]), 0);
}

/** {@link rebaseDraft} for a form of several records: each is rebased on its own fields. */
export function rebaseParts<T extends { [part: string]: object }>(saved: T, draft: T, fresh: T): T {
  return Object.fromEntries(Object.keys(fresh).map((part) => [part, rebaseDraft(saved[part], draft[part], fresh[part])])) as T;
}

/** {@link rebaseDraft} for a list of records: a record the owner added, edited or removed stays so, the rest follow. */
export function rebaseList<T>(saved: T[], draft: T[], fresh: T[], keyOf: (item: T) => string): T[] {
  if (same(saved, draft)) return fresh;
  const was = new Map(saved.map((item) => [keyOf(item), item]));
  const typed = new Map(draft.map((item) => [keyOf(item), item]));
  const now = new Map(fresh.map((item) => [keyOf(item), item]));
  const kept = draft.flatMap((item) => {
    const before = was.get(keyOf(item));
    if (before === undefined) return [item];
    const current = now.get(keyOf(item));
    return current === undefined ? (same(before, item) ? [] : [item]) : [rebaseDraft(before, item, current)];
  });
  const added = fresh.filter((item) => !was.has(keyOf(item)) && !typed.has(keyOf(item)));
  return [...kept, ...added];
}
