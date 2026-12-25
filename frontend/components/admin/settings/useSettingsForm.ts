"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { useAdopt } from "../../../hooks/useAdopt";
import { useSiteChanges } from "../../../hooks/useSiteChanges";
import { countChanges, isChanged, rebaseDraft } from "../../../lib/admin/settingsDraft";
import { failureWords } from "../../../lib/failureWords";
import type { Topic } from "../../../lib/live/changes";
import { useSettingsDraft, useSettingsRead } from "./draft";

interface FormSource<T> {
  /** What is shown until the server has answered. */
  initial: T;
  /** Reads what is saved. It must reject when it cannot: a built-in value handed back instead would be saved over the real one. */
  load: () => Promise<T>;
  /** Writes the form. What it returns, if anything, is what was kept (a trimmed address), and the form shows that. */
  save: (draft: T) => Promise<T | void>;
  /** How many fields differ, for the save bar. */
  count?: (saved: T, draft: T) => number;
  /** How a value the assistant changed meets what the owner has typed since. */
  rebase?: (saved: T, draft: T, fresh: T) => T;
  /** The kinds of data that `load` reads: it runs again when the assistant changes one of them. */
  follow?: readonly Topic[];
}

export interface SettingsForm<T> {
  saved: T;
  draft: T;
  setDraft: Dispatch<SetStateAction<T>>;
  /** Changes one field. */
  set: <K extends keyof T>(key: K, value: T[K]) => void;
  /** A field's "changed" dot and its Reset; several keys when one control writes them together. */
  field: (...keys: (keyof T)[]) => { changed: boolean; onReset: () => void };
  /** Reads the saved value again and drops what is typed. */
  reload: () => void;
}

const SETTINGS: readonly Topic[] = ["settings"];

/**
 * The form of a Settings page: what is saved, what is typed, the save bar's count, Save and Discard, and what the assistant
 * changed meanwhile, which arrives under whatever the owner has typed.
 */
export function useSettingsForm<T extends object>({ initial, load, save, count = countChanges, rebase = rebaseDraft, follow = SETTINGS }: FormSource<T>): SettingsForm<T> {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Until the first answer the form holds built-in values, so nothing in it counts as an edit to save.
  const [arrived, setArrived] = useState(false);

  const reload = useSettingsRead(async () => {
    const value = await load();
    setSaved(value);
    setDraft(value);
    setArrived(true);
  });
  const adopt = useAdopt(saved, setSaved, setDraft, rebase);
  useSiteChanges(follow, () => load().then(adopt, () => undefined));

  async function onSave() {
    setSaving(true);
    setError(null);
    try {
      const kept = await save(draft);
      setSaved(kept ?? draft);
      if (kept) setDraft(kept);
    } catch (reason) {
      setError(failureWords(reason, "not saved"));
    } finally {
      setSaving(false);
    }
  }
  useSettingsDraft({ changes: arrived ? count(saved, draft) : 0, saving, error, onSave, onDiscard: () => setDraft(saved) });

  const set = <K extends keyof T>(key: K, value: T[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const field = (...keys: (keyof T)[]) => ({
    changed: keys.some((key) => isChanged(saved, draft, key)),
    onReset: () => setDraft((current) => ({ ...current, ...Object.fromEntries(keys.map((key) => [key, saved[key]])) })),
  });
  return { saved, draft, setDraft, set, field, reload };
}
