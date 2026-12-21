import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GuestbookPage } from "../../components/guestbook/GuestbookPage";
import { fetchGuestbook } from "../../lib/guestbook";
import { fetchSiteFeatures, fetchSiteWords } from "../../lib/siteTheme";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await fetchSiteWords()).guestbook };
}
export const dynamic = "force-dynamic";

export default async function Guestbook() {
  const [features, words] = await Promise.all([fetchSiteFeatures(), fetchSiteWords()]);
  if (!features.guestbook) notFound();
  return <GuestbookPage notes={await fetchGuestbook()} name={words.guestbook} />;
}
