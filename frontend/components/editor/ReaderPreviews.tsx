"use client";

import { TITLE_SHOWN } from "../../lib/editor/metadata";
import { measureIdea, measureOpening } from "../../lib/editor/titleLab";
import type { EditorFields } from "../../lib/editor/formState";
import { pathPrefix, slugify } from "../../lib/editor/address";
import { SITE_URL } from "../../lib/site";

const HOST = new URL(SITE_URL).host;

/** The document as a search engine lists it; `title` and `description` stand in for its own, to judge a proposal by. */
export function SearchResultPreview({ fields, title, description }: { fields: EditorFields; title?: string; description?: string }) {
  const path = `${pathPrefix(fields.kind)}${fields.slug || slugify(fields.title)}`;
  return (
    <div className="ed-serp" role="group" aria-label="Search preview">
      <div className="u">
        {HOST} › {path.split("/").filter(Boolean).join(" › ") || "…"}
      </div>
      <div className="t">{title || fields.title || "Untitled"}</div>
      <div className="s">{description || fields.metaDescription || fields.summary || "No summary yet: search engines will pick a sentence from the page."}</div>
    </div>
  );
}

/**
 * The document as the card a shared link unfolds into, cut where a network would cut it. The share title wins over the title and
 * the share image over the cover picture.
 */
export function SharedLinkPreview({ fields }: { fields: EditorFields }) {
  const picture = fields.ogImage.trim() || fields.coverImage;
  return (
    <div className="ed-sharecard" role="group" aria-label="Shared link preview">
      <div className="ea-img">
        {/* An uploaded URL of unknown size: next/image can't lay it out. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {picture ? <img src={picture} alt="" /> : "generated card"}
      </div>
      <div className="txt">
        <small>{HOST}</small>
        <b>{measureIdea(fields.ogTitle.trim() || fields.title.trim(), TITLE_SHOWN).shown || "Untitled"}</b>
        <span>{measureOpening(fields.metaDescription || fields.summary).shown || "No summary yet: the card shows the title alone."}</span>
      </div>
    </div>
  );
}
