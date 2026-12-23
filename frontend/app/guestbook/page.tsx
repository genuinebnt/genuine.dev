import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExtrasNumeralView } from "../../components/extras/ExtrasNumeralView";
import { ExtrasPage } from "../../components/extras/ExtrasPage";
import { GuestbookBoard } from "../../components/guestbook/GuestbookBoard";
import { fetchGuestbook } from "../../lib/guestbook";
import { fetchSiteFeatures, fetchSiteWords } from "../../lib/siteTheme";
import { timed } from "../../lib/speed/timed";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await fetchSiteWords()).guestbook };
}
export const dynamic = "force-dynamic";

export default timed(async function Guestbook() {
  const [features, words] = await Promise.all([fetchSiteFeatures(), fetchSiteWords()]);
  if (!features.guestbook) notFound();
  const notes = await fetchGuestbook();
  return (
    <ExtrasPage
      page="guestbook"
      eyebrow={words.guestbook}
      title="Say hello"
      lede="Leave a short note. I read each one before it appears here."
      colour="var(--acc)"
      aside={<ExtrasNumeralView value={notes.length} unit={notes.length === 1 ? "signature" : "signatures"} />}
    >
      <GuestbookBoard notes={notes} />
    </ExtrasPage>
  );
});
