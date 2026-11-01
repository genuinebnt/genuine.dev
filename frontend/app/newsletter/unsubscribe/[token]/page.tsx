import type { Metadata } from "next";
import { NewsletterOutcome } from "../../../../components/status/NewsletterOutcome";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <NewsletterOutcome action="unsubscribe" token={token} latest={null} />;
}
