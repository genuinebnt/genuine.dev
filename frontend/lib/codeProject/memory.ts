/** What the project popup remembers about one block, per browser: never part of the post. */
export interface PopupMemory {
  readonly file?: string;
  readonly step?: number | null;
  readonly treeWidth?: number;
  /** The file beside the main one in the popup's split view; `null` once it was closed. */
  readonly split?: string | null;
}

/** Narrowest and widest the explorer may be dragged, in pixels. */
export const TREE_MIN = 160;
export const TREE_MAX = 480;

const HINT_KEY = "cp.hint";

function key(page: string, block: string): string {
  return `cp.m.${page}#${block}`;
}

/** Reads what was saved for a block; a missing, damaged or foreign value reads as nothing remembered. */
export function loadMemory(storage: Pick<Storage, "getItem"> | null, page: string, block: string): PopupMemory {
  try {
    const raw = storage?.getItem(key(page, block));
    if (!raw) return {};
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return {};
    const { file, step, treeWidth, split } = value as Record<string, unknown>;
    return {
      ...(typeof file === "string" ? { file } : {}),
      ...(typeof step === "number" && Number.isInteger(step) && step >= 0 ? { step } : step === null ? { step: null } : {}),
      ...(typeof split === "string" ? { split } : split === null ? { split: null } : {}),
      ...(typeof treeWidth === "number" && Number.isFinite(treeWidth) ? { treeWidth: clampTreeWidth(treeWidth, Infinity) } : {}),
    };
  } catch {
    return {};
  }
}

/** Merges `patch` into what is saved; storage that refuses (private mode, full) just means it is forgotten. */
export function saveMemory(
  storage: Pick<Storage, "getItem" | "setItem"> | null,
  page: string,
  block: string,
  patch: PopupMemory,
): void {
  try {
    storage?.setItem(key(page, block), JSON.stringify({ ...loadMemory(storage, page, block), ...patch }));
  } catch {
    /* the popup works the same without a memory */
  }
}

export function hintSeen(storage: Pick<Storage, "getItem"> | null): boolean {
  try {
    return storage?.getItem(HINT_KEY) === "1";
  } catch {
    return true; // no storage: do not nag on every visit
  }
}

export function markHintSeen(storage: Pick<Storage, "setItem"> | null): void {
  try {
    storage?.setItem(HINT_KEY, "1");
  } catch {
    /* seen for this visit only */
  }
}

/** The explorer keeps room for the code: at most 60% of the space it shares, between the two limits. */
export function clampTreeWidth(width: number, available: number): number {
  const most = Math.min(TREE_MAX, Math.max(TREE_MIN, available * 0.6));
  return Math.round(Math.min(most, Math.max(TREE_MIN, width)));
}
