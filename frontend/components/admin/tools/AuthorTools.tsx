"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { adminList } from "../../../lib/admin/client";
import type { AdminItem } from "../../../lib/admin/types";
import { getToken } from "../../../lib/auth";
import ContentHealthCard from "./ContentHealthCard";
import ImportCard from "./ImportCard";
import ReviewLinksCard from "./ReviewLinksCard";
import SocialCardPanel from "./SocialCardPanel";
import WritingGoalsCard from "./WritingGoalsCard";

/**
 * Author tools (docs/redesign AuthorTools): the owner's cards for getting a draft out
 * of the door. Cards about one document (review links, social card) work on the one
 * picked above them, which `?doc=` preselects so a review-comment notification lands
 * on its draft. An import adds its draft to the picker.
 */
export default function AuthorTools() {
  const router = useRouter();
  const params = useSearchParams();
  const [docs, setDocs] = useState<AdminItem[] | null>(null);
  const [slug, setSlug] = useState<string | null>(params.get("doc"));

  const loadDocs = useCallback(() => {
    adminList().then(
      (items) => {
        const sorted = byReviewNeed(items);
        setDocs(sorted);
        setSlug((current) => (current && items.some((d) => d.slug === current) ? current : (sorted[0]?.slug ?? null)));
      },
      () => router.push("/admin/login"),
    );
  }, [router]);

  useEffect(() => {
    if (!getToken()) {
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
    <div className="cal-page">
      <div className="cal-wrap">
        <div className="cal-title">
          <div>
            <div className="k-ly-crumb">
              <span>Library</span>
              <i>/</i>
              <span>Author tools</span>
            </div>
            <h1 className="cal-h1">
              Author <em className="rgb">tools.</em>
            </h1>
          </div>
          <Link className="cal-link" href="/admin">
            Library →
          </Link>
        </div>

        <div className="at-pick k-fld">
          <label htmlFor="at-doc">Working on</label>
          <select
            id="at-doc"
            className="k-select"
            value={slug ?? ""}
            disabled={!docs || docs.length === 0}
            onChange={(e) => pick(e.target.value)}
          >
            {(docs ?? []).map((d) => (
              <option key={d.slug} value={d.slug}>
                {d.title || d.slug} · {d.kind} · {d.status}
              </option>
            ))}
          </select>
        </div>

        <div className="at">
          <ReviewLinksCard slug={slug} />
          <ContentHealthCard />
          <WritingGoalsCard />
          <SocialCardPanel item={picked} />
          <ImportCard onImported={loadDocs} />
        </div>
      </div>
    </div>
  );
}

/** Drafts and scheduled posts first (what gets sent for review), newest edit first within each. */
function byReviewNeed(items: AdminItem[]): AdminItem[] {
  const rank = (d: AdminItem) => (d.status === "published" ? 1 : 0);
  return [...items].sort((a, b) => rank(a) - rank(b) || b.updated_at.localeCompare(a.updated_at));
}
