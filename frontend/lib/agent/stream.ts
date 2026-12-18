import { FRAME_KINDS, type Frame } from "./wire";

const KNOWN = new Set<string>(FRAME_KINDS);

/**
 * Splits what has arrived so far into whole frames and the unfinished tail. A line that is not a frame this client knows is
 * skipped, so a newer server that adds a frame kind does not break an older page.
 */
export function takeFrames(buffer: string): { frames: Frame[]; rest: string } {
  const lines = buffer.split("\n");
  const rest = lines.pop() ?? "";
  const frames: Frame[] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      const value = JSON.parse(line) as { t?: unknown };
      if (typeof value.t === "string" && KNOWN.has(value.t)) frames.push(value as Frame);
    } catch {
      // A line that is not JSON cannot be a frame; the stream goes on.
    }
  }
  return { frames, rest };
}
