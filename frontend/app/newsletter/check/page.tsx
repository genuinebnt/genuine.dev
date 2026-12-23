import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CheckInbox } from "../../../components/status/CheckInbox";
import { FOLLOW_EMAIL_HREF } from "../../../lib/navigation";

export const metadata: Metadata = { title: "Check your inbox", robots: { index: false } };

export default async function CheckInboxPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  if (!email) redirect(FOLLOW_EMAIL_HREF);
  return <CheckInbox email={email} />;
}
