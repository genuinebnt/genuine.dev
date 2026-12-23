import { FRAME_KINDS, type Frame } from "./wire";

const KNOWN = new Set<string>(FRAME_KINDS);

/** Splits what has arrived so far into the JSON of each whole line and the unfinished tail. A line that is not JSON is skipped. */
export function takeLines(buffer: string): { values: unknown[]; rest: string } {
  const lines = buffer.split("\n");
  const rest = lines.pop() ?? "";
  const values = lines.flatMap((line): unknown[] => {
    if (!line.trim()) return [];
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  });
  return { values, rest };
}

/**
 * Splits what has arrived so far into whole frames and the unfinished tail. A line that is not a frame this client knows is
 * skipped, so a newer server that adds a frame kind does not break an older page.
 */
export function takeFrames(buffer: string): { frames: Frame[]; rest: string } {
  const { values, rest } = takeLines(buffer);
  const frames = values.filter((value): value is Frame => {
    const kind = (value as { t?: unknown } | null)?.t;
    return typeof kind === "string" && KNOWN.has(kind);
  });
  return { frames, rest };
}
