"use client";

import dynamic from "next/dynamic";
import { useReading } from "../../../../lib/agent/finished/open";

const ReadFinished = dynamic(() => import("./ReadFinished"), { ssr: false });

/** Where a post is read with its waiting changes in it. It stands beside the assistant, not in it, so the reading stays open while the cards it was opened from are answered away. */
export default function FinishedHost() {
  const reading = useReading();
  return reading && <ReadFinished key={reading.slug} slug={reading.slug} asked={reading.asked} />;
}
