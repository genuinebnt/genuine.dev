import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CheckInbox } from "../../../components/status/CheckInbox";

export const metadata: Metadata = { title: "Check your inbox", robots: { index: false } };

export default async function CheckInboxPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  if (!email) redirect("/#subscribe");
  return <CheckInbox email={email} />;
}
