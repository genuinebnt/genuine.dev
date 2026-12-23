import { useSyncExternalStore } from "react";
import type { Asker } from "../basedOn";
import type { Waiting } from "../inbox";
import type { Finding } from "../wire";
import { emptySession, type Session } from "./session";

/** A waiting change as the finished reading takes it: from a card on screen or from the list of what waits. */
export type Asked = Pick<Waiting, "run" | "call" | "tool" | "args" | "proposal"> & Asker & { findings?: Finding[] };

/** A call's id is only unique within its run. */
export const nameOf = ({ run, call }: Pick<Asked, "run" | "call">) => `${run} ${call}`;

type Reading = { slug: string; asked: Asked[] };

let reading: Reading | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

/** What the owner had decided for a post when they closed it without applying, so opening it again goes on from there. */
const left = new Map<string, Session>();

export const sessionOf = (slug: string): Session => left.get(slug) ?? emptySession;
export function keepSession(slug: string, session: Session | null) {
  if (session) left.set(slug, session);
  else left.delete(slug);
}

/** Opens the post with its waiting changes in it. `asked` are the ones on the card pressed; the rest of the post's join them. */
export function openFinished(slug: string, asked: Asked[]) {
  reading = { slug, asked };
  tell();
}

export function closeFinished() {
  reading = null;
  tell();
}

/** The post being read finished, if any. */
export function useReading(): Reading | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => reading,
    () => null,
  );
}
