import type { Metadata } from "next";
import { ReviewDraft } from "../../../components/review/ReviewDraft";

// A draft shared for review is private: never indexed, never cached by a crawler.
export const metadata: Metadata = { title: "Draft for review", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ReviewDraft token={token} />;
}
