/** The reader's own view of code blocks. Never saved in a post; remembered in the browser. */
export interface ViewOptions {
  readonly wrap: boolean;
  readonly lineNumbers: boolean;
  /** Dim the lines a step does not point at. Off is the "don't dim" switch. */
  readonly dim: boolean;
  /** Percent of the normal code size. */
  readonly textSize: number;
  /** Show deleted lines (`diff`), or the file as it ends up (`result`). */
  readonly changes: "diff" | "result";
}

export const DEFAULT_VIEW: ViewOptions = { wrap: false, lineNumbers: true, dim: true, textSize: 100, changes: "diff" };

export const TEXT_SIZES = [80, 90, 100, 110, 120, 140] as const;
export const VIEW_STORAGE_KEY = "genuine.codeProject.view";

/** The next size up or down the ladder; stays put at either end. */
export function stepTextSize(size: number, direction: 1 | -1): number {
  const at = TEXT_SIZES.findIndex((s) => s >= size);
  const from = at === -1 ? TEXT_SIZES.length - 1 : at;
  return TEXT_SIZES[Math.max(0, Math.min(TEXT_SIZES.length - 1, from + direction))];
}

/** Reads what was stored, keeping only values of the right type so a stale entry cannot break the block. */
export function parseViewOptions(raw: string | null): ViewOptions {
  if (!raw) return DEFAULT_VIEW;
  try {
    const data = JSON.parse(raw) as Partial<Record<keyof ViewOptions, unknown>>;
    return {
      wrap: typeof data.wrap === "boolean" ? data.wrap : DEFAULT_VIEW.wrap,
      lineNumbers: typeof data.lineNumbers === "boolean" ? data.lineNumbers : DEFAULT_VIEW.lineNumbers,
      dim: typeof data.dim === "boolean" ? data.dim : DEFAULT_VIEW.dim,
      textSize: TEXT_SIZES.includes(data.textSize as (typeof TEXT_SIZES)[number]) ? (data.textSize as number) : DEFAULT_VIEW.textSize,
      changes: data.changes === "result" ? "result" : "diff",
    };
  } catch {
    return DEFAULT_VIEW;
  }
}

export function loadViewOptions(storage: Pick<Storage, "getItem"> | null): ViewOptions {
  try {
    return parseViewOptions(storage?.getItem(VIEW_STORAGE_KEY) ?? null);
  } catch {
    return DEFAULT_VIEW;
  }
}

export function saveViewOptions(storage: Pick<Storage, "setItem"> | null, options: ViewOptions): void {
  try {
    storage?.setItem(VIEW_STORAGE_KEY, JSON.stringify(options));
  } catch {
    // Private mode or a full quota: the options just last for this visit.
  }
}
