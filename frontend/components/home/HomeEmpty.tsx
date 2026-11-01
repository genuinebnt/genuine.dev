import type { CSSProperties } from "react";
import { splitTagline } from "../../lib/footer";
import { NewsletterForm } from "../footer/NewsletterForm";

/** Home before the first post (board Empty, "Home · no posts yet"). */
export function HomeEmpty({ tagline }: { tagline: string }) {
  const { lead, last } = splitTagline(tagline);
  return (
    <section className="hm-empty">
      <div className="k-eyebrow" style={{ "--c": "var(--acc)" } as CSSProperties}>
        <span className="dot k-ping" />
        Coming soon
      </div>
      <h1 className="h-hero">
        {lead}
        <em className="rgb">{last}</em>
      </h1>
      <p className="k-lede">The first post is being written. Subscribe and it arrives in your inbox the day it ships.</p>
      <NewsletterForm id="home-subscribe" />
      <div className="hm-ghosts" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
    </section>
  );
}
