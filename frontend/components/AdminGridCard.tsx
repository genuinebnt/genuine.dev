"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { AdminItem } from "../lib/admin/types";
import {
  adminRowAccent,
  adminRowDateDisplay,
  adminRowTags,
  adminRowTopic,
  effectiveStatus,
  statusBadgeClass,
} from "../lib/adminDocs";

/** Same tag cap `ArticleGridCard` uses, for the same reason: keep the card
 *  height predictable in a grid regardless of how many tags a doc carries. */
const CARD_TAG_LIMIT = 4;

/** Grid-mode counterpart to the admin content table's row. No checkbox/bulk-select
 *  here — same scope boundary every grid view in this codebase already has (public
 *  grids don't support selection either); bulk actions stay a list-view feature. */
export function AdminGridCard({ row }: { row: AdminItem }) {
  const router = useRouter();
  const topic = adminRowTopic(row);
  const tags = adminRowTags(row);
  const accent = adminRowAccent(row);
  const displayStatus = effectiveStatus(row);
  const date = adminRowDateDisplay(row);
  const href = `/admin/edit/${row.slug}`;

  return (
    <div
      className="feat-card"
      onClick={() => router.push(href)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          router.push(href);
        }
      }}
      role="link"
      tabIndex={0}
      aria-label={`Edit ${row.title}`}
    >
      <div
        className={`fc-bar${accent.cssClass ? ` ${accent.cssClass}` : ""}`}
        style={!accent.cssClass ? { background: accent.color } : undefined}
      />
      <div className="fc-body">
        <div className="fc-toprow">
          <span className="fc-tag" style={{ color: accent.color }}>
            {topic || row.kind}
          </span>
          <span className={`status-badge ${statusBadgeClass(displayStatus)}`}>{displayStatus}</span>
        </div>
        <div className="fc-title">{row.title}</div>
        <div className="pt-slug">{row.slug}</div>
        {tags.length > 0 && (
          <div className="pt-tags fc-chips">
            {tags.slice(0, CARD_TAG_LIMIT).map((t) => (
              <span key={t} className="pt-tag">
                {t}
              </span>
            ))}
            {tags.length > CARD_TAG_LIMIT && (
              <span className="pt-tag pt-tag-more" title={tags.slice(CARD_TAG_LIMIT).join(", ")}>
                +{tags.length - CARD_TAG_LIMIT}
              </span>
            )}
          </div>
        )}
        <div className="fc-meta">
          <span className={`admin-date ${date.tone}`}>{date.label}</span>
          <span className="admin-kind">{row.kind}</span>
        </div>
        <div className="row-actions" onClick={(e) => e.stopPropagation()}>
          <Link className="ra" href={href}>
            edit
          </Link>
        </div>
      </div>
    </div>
  );
}
