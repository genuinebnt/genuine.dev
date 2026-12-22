"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { adminList } from "../../../lib/admin/client";
import type { AdminItem } from "../../../lib/admin/types";
import { hasSession } from "../../../lib/auth";
import { useLoadError } from "../../../hooks/useLoadError";
import LoadError from "../LoadError";
import FindReplacePanel from "./FindReplacePanel";
import ImportCard from "./ImportCard";
import ReviewLinksCard from "./ReviewLinksCard";
import ReviewRequestsPanel from "./ReviewRequestsPanel";
import SiteHealthCard from "./SiteHealthCard";
import SocialCardPanel from "./SocialCardPanel";
import WritingGoalsCard from "./WritingGoalsCard";
import { Select } from "@/components/ui/Select";

/**
 * Author tools (docs/redesign AuthorTools): the owner's cards for getting a draft out
 * of the door. Cards about one document (review links, social card) work on the one
 * picked above them, which `?doc=` preselects so a review-comment notification lands
 * on its draft. An import adds its draft to the picker.
 */
export default function AuthorTools() {
  const router = useRouter();
  const { reason: loadError, failed, loaded } = useLoadError();
  const params = useSearchParams();
  const [docs, setDocs] = useState<AdminItem[] | null>(null);
  const [slug, setSlug] = useState<string | null>(params.get("doc"));

  // The list of every request and the picked draft's own card show the same links: a change in one reads the other again.
  const [reviewsHere, setReviewsHere] = useState(0);
  const [reviewsThere, setReviewsThere] = useState(0);

  const loadDocs = useCallback(() => {
    adminList().then(
      (items) => {
        const sorted = byReviewNeed(items);
        loaded();
        setDocs(sorted);
        setSlug((current) => (current && items.some((d) => d.slug === current) ? current : (sorted[0]?.slug ?? null)));
      },
      failed,
    );
  }, [failed, loaded]);

  useEffect(() => {
    if (!hasSession()) {
      router.push("/admin/login");
      return;
    }
    loadDocs();
  }, [router, loadDocs]);

  const picked = docs?.find((d) => d.slug === slug) ?? null;

  const pick = (next: string) => {
    setSlug(next);
    router.replace(`/admin/tools?doc=${encodeURIComponent(next)}`, { scroll: false });
  };

  return (
    <div className="c-page">
      <div className="c-wrap">
        <div className="c-title">
          <div>
            <div className="ly-crumb">
              <span>Library</span>
              <i>/</i>
              <span>Author tools</span>
            </div>
            <h1 className="c-h1">
              Author <em className="rgb">tools.</em>
            </h1>
          </div>
          <Link className="c-link" href="/admin">
            Library →
          </Link>
        </div>

        <ReviewRequestsPanel
          version={reviewsHere + reviewsThere}
          onChanged={() => setReviewsHere((n) => n + 1)}
        />
        {docs === null && loadError ? (
          <LoadError title="Your documents could not be loaded" reason={loadError} onRetry={loadDocs} />
        ) : (
          <div className="at-pick k-fld">
            <label htmlFor="at-doc">Working on</label>
            <Select
              id="at-doc"
              value={slug ?? ""}
              disabled={!docs || docs.length === 0}
              onChange={pick}
              options={(docs ?? []).map((d) => ({ value: d.slug, label: d.title || d.slug, detail: `${d.kind} · ${d.status}` }))}
            />
          </div>
        )}

        <div className="at-page">
          <ReviewLinksCard key={reviewsHere} slug={slug} onChanged={() => setReviewsThere((n) => n + 1)} />
          <SiteHealthCard />
          <WritingGoalsCard />
          <SocialCardPanel item={picked} />
          <ImportCard onImported={loadDocs} />
        </div>
        <FindReplacePanel />
      </div>
    </div>
  );
}

/** Drafts and scheduled posts first (what gets sent for review), newest edit first within each. */
function byReviewNeed(items: AdminItem[]): AdminItem[] {
  const rank = (d: AdminItem) => (d.status === "published" ? 1 : 0);
  return [...items].sort((a, b) => rank(a) - rank(b) || b.updated_at.localeCompare(a.updated_at));
}
