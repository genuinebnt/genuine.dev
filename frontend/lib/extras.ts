import { askApi } from "./speed/answers";

/** How many things each Extras page holds (`GET /api/extras`). */
export type ExtrasCounts = { glossary: number; guestbook: number; til: number; changelog: number };

export const NO_COUNTS: ExtrasCounts = { glossary: 0, guestbook: 0, til: 0, changelog: 0 };

export async function fetchExtrasCounts(): Promise<ExtrasCounts> {
  try {
    const res = await askApi("/api/extras");
    return res.ok ? ((await res.json()) as ExtrasCounts) : NO_COUNTS;
  } catch {
    return NO_COUNTS;
  }
}
