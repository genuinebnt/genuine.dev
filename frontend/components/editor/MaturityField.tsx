"use client";

import { useEffect, useState } from "react";
import { adminRevisions } from "../../lib/admin/client";
import { MATURITIES, MATURITY_GLYPH, postMaturity, promotion, type PostMaturity } from "../../lib/maturity";
import { Select } from "@/components/ui/Select";
import type { EditorSession } from "./useEditorSession";
import { useSetField } from "./useSetField";

const dismissKey = (slug: string) => `maturity-dismissed:${slug}`;
const label = (maturity: PostMaturity) => `${MATURITY_GLYPH[maturity]} ${maturity[0].toUpperCase()}${maturity.slice(1)}`;

/**
 * How settled the post is (board A6): a seedling, a budding post or an evergreen one, shown to readers beside the level.
 * Once the post is live it may be offered the next step, worked out from how often it was edited, how many posts link to it and
 * its age; the offer is the author's to take, and "Not yet" is remembered for 90 days.
 */
export function MaturityField({ session }: { session: EditorSession }) {
  const { fields, initial, docs } = session;
  const setField = useSetField();
  const slug = initial.slug;
  const publishedAt = docs.find((doc) => doc.slug === slug)?.published_at ?? null;
  const [counts, setCounts] = useState<{ edits: number; backlinks: number } | null>(null);
  const [dismissedAt, setDismissedAt] = useState<number | null>(null);
  const [now] = useState(() => Date.now());
  const maturity = postMaturity({ maturity: fields.maturity });

  // Looked up once for a live post; a draft has no links or age to judge.
  useEffect(() => {
    if (!slug || !publishedAt) return;
    let cancelled = false;
    try {
      const saved = Number(localStorage.getItem(dismissKey(slug)));
      setDismissedAt(Number.isFinite(saved) && saved > 0 ? saved : null);
    } catch {
      setDismissedAt(null);
    }
    Promise.all([adminRevisions(slug), fetch(`/api/posts/${encodeURIComponent(slug)}`).then((res) => (res.ok ? res.json() : { backlinks: [] }))])
      .then(([revisions, post]) => {
        if (!cancelled) setCounts({ edits: revisions.length, backlinks: Array.isArray(post.backlinks) ? post.backlinks.length : 0 });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [slug, publishedAt]);

  const offer = counts ? promotion({ maturity, edits: counts.edits, backlinks: counts.backlinks, publishedAt, now, dismissedAt }) : null;

  return (
    <div className="k-fld" data-tile="maturity">
      <label htmlFor="ed-f-maturity">Maturity</label>
      <Select
        id="ed-f-maturity"
        ariaLabel="Maturity"
        value={fields.maturity}
        onChange={(value) => setField("maturity", value)}
        options={[{ value: "", label: "Not set" }, ...MATURITIES.map((value) => ({ value, label: label(value) }))]}
      />
      <span className="k-help">Readers see it beside the level: a seedling is a first thought, an evergreen post is one you keep current.</span>
      {offer && (
        <div className="ab-card a" role="status">
          <span className="ab-k a">Promotion suggested</span>
          <p>
            “{initial.title}” is {maturity}. {offer.because}
          </p>
          <div className="ab-btns">
            <button type="button" className="ab-btn pri sm" onClick={() => setField("maturity", offer.to)}>
              Make {offer.to}
            </button>
            <button
              type="button"
              className="ab-btn sm ghost"
              onClick={() => {
                try {
                  localStorage.setItem(dismissKey(slug), String(now));
                } catch {
                  // Storage blocked: it asks again next visit.
                }
                setDismissedAt(now);
              }}
            >
              Not yet
            </button>
          </div>
          <span className="ab-m">You decide. A dismissal is remembered for 90 days.</span>
        </div>
      )}
    </div>
  );
}
