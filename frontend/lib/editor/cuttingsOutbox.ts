/**
 * Cuttings on their way to the server, kept in this browser until they arrive: closing the tab or losing the connection right
 * after a deletion must not lose what was deleted. They are sent one at a time, in order, so a cutting that was put back is
 * never kept again by a late request.
 */

import { adminKeepCutting, adminRemoveCutting, ApiRequestError } from "../admin/client";
import type { CuttingBody } from "../admin/types";
import { isRetryableStatus } from "./saveState";

type Entry = { key: string; slug: string; id: string; body: CuttingBody | null };

const STORAGE_KEY = "editor-cuttings-outbox";
/** Holds the entries when storage is full or blocked. */
let inMemory: Entry[] | null = null;
let sending: Promise<void> | null = null;

function read(): Entry[] {
  if (inMemory) return inMemory;
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(stored) ? (stored as Entry[]) : [];
  } catch {
    return [];
  }
}

function write(entries: Entry[]) {
  try {
    if (entries.length > 0) localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    else localStorage.removeItem(STORAGE_KEY);
    inMemory = null;
  } catch {
    inMemory = entries;
  }
}

/** Whether it is worth trying again: no answer, the server busy, or the sign-in ended. Anything else would be refused every time. */
const worthRetrying = (error: unknown) => !(error instanceof ApiRequestError) || error.status === 401 || isRetryableStatus(error.status);

async function sendAll() {
  for (let next = read()[0]; next; next = read()[0]) {
    const { key, slug, id, body } = next;
    try {
      await (body ? adminKeepCutting(slug, id, body) : adminRemoveCutting(slug, id));
    } catch (error) {
      if (worthRetrying(error)) return;
    }
    write(read().filter((entry) => entry.key !== key));
  }
}

/** Sends what waits; resolves when nothing does, or when the server cannot be reached for now. */
export function sendCuttings(): Promise<void> {
  sending ??= sendAll().finally(() => {
    sending = null;
  });
  return sending;
}

/** Stores a cutting of the document at `slug`, or takes it away with `null`. */
export function queueCutting(slug: string, id: string, body: CuttingBody | null) {
  write([...read(), { key: crypto.randomUUID(), slug, id, body }]);
  void sendCuttings();
}
