import type { Metadata } from "next";
import { CommentAlertOutcome } from "../../../../components/status/CommentAlertOutcome";

export const metadata: Metadata = { title: "Stop reply alerts", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <CommentAlertOutcome action="stop" token={token} />;
}
