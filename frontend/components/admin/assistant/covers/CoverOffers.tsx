"use client";

import dynamic from "next/dynamic";
import type { RunView } from "../../../../lib/agent/reducer";
import Closable from "../Closable";

// The catalogue of drawings and their words is large, and few conversations are about a cover.
const CoverOffer = dynamic(() => import("./CoverOffer"), { ssr: false });

/** The posts this answer offered covers for: a stored one says so itself, one on screen by its steps. */
function offered({ covers, steps }: RunView): string[] {
  const calls = steps.filter(({ call, state }) => call.tool === "docs.offer_covers" && state === "ok");
  const slugs = calls.map(({ call }) => (call.args as { slug?: unknown } | null)?.slug);
  return [...new Set([...(covers ?? []), ...slugs.filter((slug) => typeof slug === "string")])];
}

/** A card for each post this answer was asked to find a cover for. */
export default function CoverOffers({ view }: { view: RunView }) {
  return offered(view).map((slug) => {
    const name = `covers ${view.runId} ${slug}`;
    return (
      <Closable key={slug} name={name} folded={`Covers for “${slug}”`}>
        <CoverOffer name={name} slug={slug} />
      </Closable>
    );
  });
}
