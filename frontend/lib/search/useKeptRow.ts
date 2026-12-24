"use client";

import { useEffect, useMemo, useState } from "react";
import { timeAgo } from "../admin/notifications";
import { changesOf, listJournal } from "../agent/journal";
import type { ThreadSummary } from "../agent/threads";
import { plural } from "../plural";
import type { PaletteItem } from "./palette";
import type { AskConversation } from "./useAskConversation";

/** How a conversation stands, in the few words its row has room for: what it waits for comes first, else when it was and what it changed. */
export function standingOf(stands: "waits" | "answering" | null, at: string, changes: number, now: Date): string {
  if (stands === "waits") return "Waits for your yes";
  if (stands === "answering") return "Answering now";
  return [timeAgo(at, now), changes > 0 && `${plural(changes, "change")} made`].filter(Boolean).join(" · ");
}

/** The row that goes on with the conversation ⌘K was closed on, while it is `wanted`; null when there is none. */
export function useKeptRow(kept: AskConversation["kept"], chats: ThreadSummary[], wanted: boolean): Extract<PaletteItem, { type: "kept" }> | null {
  const runs = (kept?.turns ?? []).flatMap(({ view }) => (view.runId && !view.changedNothing ? [view.runId] : [])).join(" ");
  const [changed, setChanged] = useState({ runs: "", count: 0 });
  useEffect(() => {
    if (!wanted || !runs) return;
    const controller = new AbortController();
    void Promise.all(runs.split(" ").map((run) => listJournal(run, controller.signal))).then(
      (lists) => setChanged({ runs, count: lists.flatMap(changesOf).filter(({ inEffect }) => inEffect).length }),
      () => undefined,
    );
    return () => controller.abort();
  }, [wanted, runs]);

  const { id, title, at } = kept ?? {};
  const chat = chats.find((one) => one.id === id);
  const stands = kept?.stands ?? (chat?.state === "needs_you" ? "waits" : chat?.state === "running" ? "answering" : null);
  const count = changed.runs === runs ? changed.count : 0;
  const name = chat?.title ?? title;
  const when = chat?.updated_at ?? at;
  return useMemo(() => (wanted && name && when ? { type: "kept", title: name, sub: standingOf(stands, when, count, new Date()) } : null), [wanted, name, when, stands, count]);
}
