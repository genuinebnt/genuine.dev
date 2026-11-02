import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NewsletterDigest } from "../../../../../components/status/NewsletterDigest";

export const metadata: Metadata = { title: "Newsletter digest", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ token: string; mode: string }> }) {
  const { token, mode } = await params;
  if (mode !== "on" && mode !== "off") notFound();
  return <NewsletterDigest token={token} mode={mode} />;
}
