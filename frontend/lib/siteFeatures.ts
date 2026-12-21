import { authed } from "./admin/client";

/** Optional parts of the site and the names of its sections. Mirrors `backend/src/domain/site_features.rs`. */
export type SiteFeatures = {
  guestbook: boolean;
  til: boolean;
  glossary: boolean;
  newsletter: boolean;
  code_runner: boolean;
};

export type SiteWords = {
  writing: string;
  til: string;
  guestbook: string;
};

export const DEFAULT_SITE_FEATURES: SiteFeatures = { guestbook: true, til: true, glossary: true, newsletter: true, code_runner: true };
export const DEFAULT_SITE_WORDS: SiteWords = { writing: "Articles", til: "TIL", guestbook: "Guestbook" };

/** The longest word the server accepts, so the field can say so. */
export const MAX_WORD_LENGTH = 24;

/** The switched-off features as the words of `html[data-features-off]`, which `_features.scss` and the glossary read. */
export function featuresOffAttribute(features: SiteFeatures): string | undefined {
  const off = [
    !features.guestbook && "guestbook",
    !features.til && "til",
    !features.glossary && "glossary",
    !features.newsletter && "newsletter",
    !features.code_runner && "code-runner",
  ].filter(Boolean);
  return off.length > 0 ? off.join(" ") : undefined;
}

/** Whether the page it is called in shows `feature`: false once the owner switched it off. Without a page (server, tests) every feature counts as on. */
export function featureIsOn(feature: keyof SiteFeatures): boolean {
  if (typeof document === "undefined") return true;
  const off = document.documentElement.dataset.featuresOff?.split(" ") ?? [];
  return !off.includes(feature.replace("_", "-"));
}

export async function saveSiteFeatures(features: SiteFeatures): Promise<void> {
  await authed("/api/admin/site-features", { method: "PUT", body: JSON.stringify(features) });
}

export async function saveSiteWords(words: SiteWords): Promise<void> {
  await authed("/api/admin/site-words", { method: "PUT", body: JSON.stringify(words) });
}
