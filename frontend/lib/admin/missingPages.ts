import { authed } from "./client";

/** An address readers opened that nothing answers (Settings → Redirects → Missing pages). */
export type MissingPage = {
  path: string;
  views: number;
  /** A host, "search", or null when most came without a referrer. */
  from: string | null;
  /** The address of the live page it most likely meant. */
  suggestion: string | null;
};

export type MissingPages = {
  days: number;
  missing: MissingPage[];
  /** Every page an address can point to, by title. */
  pages: { path: string; title: string }[];
};

export const adminMissingPages = async (): Promise<MissingPages> => (await authed("/api/admin/missing-pages")).json();

/** Hides an address nobody needs a redirect for, or shows it again. */
export const adminIgnoreMissingPage = (path: string, ignored: boolean) =>
  authed("/api/admin/missing-pages/ignored", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ path, ignored }),
  });

/** What the foot of the list says about the matches filled in; nothing when there are none. */
export function matchesFilledIn(missing: MissingPage[]): string | null {
  const matched = missing.filter((page) => page.suggestion).length;
  if (matched === 0) return null;
  const which =
    missing.length === 1 ? "It has" : matched === missing.length ? "All have" : `${matched} of ${missing.length} ${matched === 1 ? "has" : "have"}`;
  return `${which} a close match filled in. Nothing changes until you save.`;
}
