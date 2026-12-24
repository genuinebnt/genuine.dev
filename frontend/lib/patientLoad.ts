/** The waits before a part of the site that did not arrive is asked for again. The bundler has asked twice by then, within half a second. */
const WAITS_MS = [1000, 3000];

/** A file that is lost on the way says nothing to who waits for it, and asking again gets the same wait. After this long it counts as missing. */
const PATIENCE_MS = 30_000;

/** Whether `error` says that a file of the build did not arrive, as opposed to a fault in what was asked of it. */
export function isMissingPart(error: unknown): boolean {
  return error instanceof Error && error.name === "ChunkLoadError";
}

async function inTime<Part>(part: Promise<Part>): Promise<Part> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error("A part of the page did not come in time"), { name: "ChunkLoadError" })), PATIENCE_MS);
  });
  return Promise.race([part, late]).finally(() => clearTimeout(timer));
}

/** Runs `load`, and again after a while when a file it needs did not arrive: a phone loses its signal for a moment more often than for good. */
export function patientLoad<Part>(load: () => Promise<Part>): Promise<Part> {
  const attempt = async () => {
    for (const wait of WAITS_MS) {
      try {
        return await load();
      } catch (error) {
        if (!isMissingPart(error)) throw error;
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
    }
    return load();
  };
  return inTime(attempt());
}
