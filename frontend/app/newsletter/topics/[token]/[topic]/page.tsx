import type { Metadata } from "next";
import { NewsletterTopics } from "../../../../../components/status/NewsletterTopics";

export const metadata: Metadata = { title: "Newsletter topics", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ token: string; topic: string }> }) {
  const { token, topic } = await params;
  return <NewsletterTopics token={token} topic={topic} />;
}
