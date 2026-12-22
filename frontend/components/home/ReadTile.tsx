"use client";

import type { CSSProperties } from "react";
import { READ_PERCENT, useReadHistory } from "../../lib/readHistory";
import RollIn from "../ui/RollIn";

/** "You've read 5 of 14": this reader's share of the posts, kept in their own browser. */
export function ReadTile({ slugs }: { slugs: string[] }) {
  const history = useReadHistory();
  const read = slugs.filter((slug) => (history[slug]?.percent ?? 0) >= READ_PERCENT).length;
  const percent = slugs.length === 0 ? 0 : Math.round((read / slugs.length) * 100);
  return (
    <a className="ly-tl ring" href="#continue">
      <span className="ly-bigring" style={{ "--p": percent, "--c": "var(--grn)" } as CSSProperties}>
        <b>{percent}%</b>
      </span>
      <span>
        <em>You&apos;ve read</em>
        <strong>
          <RollIn value={read} /> of {slugs.length}
        </strong>
        <small>on this device</small>
      </span>
    </a>
  );
}
