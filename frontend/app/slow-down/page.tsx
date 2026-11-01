import type { Metadata } from "next";
import { SlowDown } from "../../components/status/SlowDown";

export const metadata: Metadata = { title: "Slow down", robots: { index: false } };

/** Seconds, clamped: the address is in the query string, so a reader can type anything. */
function secondsFrom(raw: string | undefined): number {
  const seconds = Math.floor(Number(raw));
  return Number.isFinite(seconds) ? Math.min(Math.max(seconds, 1), 3600) : 60;
}

export default async function SlowDownPage({ searchParams }: { searchParams: Promise<{ retry?: string }> }) {
  const { retry } = await searchParams;
  return <SlowDown retryAfter={secondsFrom(retry)} />;
}
