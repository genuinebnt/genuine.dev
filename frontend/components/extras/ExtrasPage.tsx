import type { CSSProperties, ReactNode } from "react";
import { extrasTabs, fetchExtrasCounts, type ExtrasKey } from "../../lib/extras";
import { fetchSiteFeatures, fetchSiteWords } from "../../lib/siteTheme";
import { ExtrasHead } from "./ExtrasHead";
import { ExtrasSwitcher } from "./ExtrasSwitcher";

/**
 * The frame the glossary, guestbook, short notes and changelog share (docs/redesign board 53): a title with one large
 * number beside it, the way to the others, then the page. `colour` is the page's own, used on the number and the switcher.
 */
export async function ExtrasPage({
  page,
  eyebrow,
  title,
  lede,
  aside,
  colour,
  children,
}: {
  page: ExtrasKey;
  eyebrow: string;
  title: string;
  lede?: string;
  aside: ReactNode;
  colour: string;
  children: ReactNode;
}) {
  const [counts, features, words] = await Promise.all([fetchExtrasCounts(), fetchSiteFeatures(), fetchSiteWords()]);
  return (
    <div className="ly-page">
      <div className="xt" style={{ "--c": colour } as CSSProperties}>
        <ExtrasHead eyebrow={eyebrow} title={title} lede={lede} aside={aside} />
        <ExtrasSwitcher tabs={extrasTabs(counts, features, words)} current={page} />
        {children}
      </div>
    </div>
  );
}
