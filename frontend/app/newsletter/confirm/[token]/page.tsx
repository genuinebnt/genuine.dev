import type { Metadata } from "next";
import { NewsletterOutcome } from "../../../../components/status/NewsletterOutcome";
import { loadFooterSummary } from "../../../../lib/footer";

export const metadata: Metadata = { title: "Confirm your subscription", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const latest = (await loadFooterSummary())?.latest ?? null;
  return <NewsletterOutcome action="confirm" token={token} latest={latest} />;
}
