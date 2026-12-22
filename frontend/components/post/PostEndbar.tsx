"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { displayTitle } from "../../lib/displayTitle";
import { COPIED_MS } from "../../lib/copyCheck";
import CheckMark from "../ui/CheckMark";
import { postPath } from "../../lib/cmsPages";
import { deriveTopic, topicColor } from "../../lib/topic";
import type { CitationSource } from "../../lib/citation";
import { CiteMenu } from "./CiteMenu";
import { LikeButton, ReactionPicks } from "./Like";
import type { RelatedPost } from "./PostPage";

/** The bar under the article: like, the three picks, copy the link and the system share sheet where there is one, then Cite (BibTeX, APA, Markdown), then a "Keep reading" row of related posts. */
export function PostEndbar({ title, slug, citation, related }: { title: string; slug: string; citation: CitationSource; related: RelatedPost[] }) {
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => setCanShare(typeof navigator.share === "function"), []);

  async function copyLink() {
    await navigator.clipboard.writeText(window.location.href.split("#")[0]);
    setCopied(true);
    window.setTimeout(() => setCopied(false), COPIED_MS);
  }

  return (
    <>
    <div className="endbar">
      <LikeButton />
      <ReactionPicks />
      <div className="endbar-acts">
        <button className="k-btn" type="button" onClick={copyLink}>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
            <path d="M6.5 9.5 9.5 6.5M7 4.5l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1M9 11.5l-1 1A2.5 2.5 0 0 1 4.5 9l1-1" />
          </svg>
          {copied ? (
            <>
              <CheckMark />
              Copied
            </>
          ) : (
            "Copy link"
          )}
        </button>
        {canShare && (
          <button
            className="k-btn"
            type="button"
            onClick={() => navigator.share({ title, url: window.location.href.split("#")[0] }).catch(() => {})}
          >
            Share
          </button>
        )}
        <CiteMenu source={citation} slug={slug} />
        <span className="k-cap">counts only, no list of who</span>
      </div>
    </div>
    {related.length > 0 && (
      <nav className="keep-reading" aria-label="Keep reading">
        <h5>Keep reading</h5>
        <ul>
          {related.slice(0, 3).map(({ post, reason }) => (
            <li key={post.slug} style={{ "--c": topicColor(deriveTopic(post.metadata)) } as React.CSSProperties}>
              <Link href={postPath(post.slug)}>
                <b data-vt-title>{displayTitle(post.title)}</b>
                <small>
                  {reason} · {post.reading_min} min
                </small>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    )}
    </>
  );
}
