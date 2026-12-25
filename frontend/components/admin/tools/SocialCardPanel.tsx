"use client";

import { areaProps, fieldProps } from "@/lib/fieldKinds";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { adminGet, failureReason } from "../../../lib/admin/client";
import { firstQuote, saveSocialCard } from "../../../lib/admin/authorTools";
import type { AdminItem, EditDoc } from "../../../lib/admin/types";
import { keptFestivals } from "../../../lib/festival/kept";
import { worldForAll } from "../../../lib/shareTheme";
import { SITE_URL } from "../../../lib/site";
import {
  CARD_QUOTE_MAX,
  CARD_TITLE_MAX,
  CARD_WIDTH,
  SOCIAL_LAYOUTS,
  cardModel,
  shareFits,
  socialSettings,
  type SocialLayout,
  type SocialSettings,
} from "../../../lib/socialCard";
import { deriveTopic, fetchTopics, type Topic } from "../../../lib/topic";
import { SocialCardArt } from "../../social/SocialCardArt";
import ErrorNote from "../../ui/ErrorNote";

const LAYOUT_LABEL: Record<SocialLayout, string> = { title: "Title", diagram: "Diagram", quote: "Quote" };

/**
 * Social card: the post's share image as it will be shared, with its layout and
 * wording. The preview is the same drawing the image route renders, scaled down.
 */
export default function SocialCardPanel({ item }: { item: AdminItem | null }) {
  const [doc, setDoc] = useState<EditDoc | null>(null);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [card, setCard] = useState<SocialSettings>({ layout: "title" });
  const [saved, setSaved] = useState<SocialSettings>({ layout: "title" });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void fetchTopics().then(setTopics);
  }, []);

  useEffect(() => {
    setDoc(null);
    setError(null);
    if (!item) return;
    adminGet(item.slug).then(
      (loaded) => {
        const settings = socialSettings(loaded.metadata);
        setDoc(loaded);
        setCard(settings);
        setSaved(settings);
      },
      (err) => setError(failureReason(err, "Couldn't load the post. Try again.")),
    );
  }, [item]);

  if (!item) return null;
  if (item.kind !== "post") {
    return (
      <section>
        <div className="k-eyebrow" style={{ "--c": "var(--acc)" } as CSSProperties}>
          <span className="dot" />
          Social card
        </div>
        <h3>See the share image before it ships.</h3>
        <p className="k-cap">Share images are drawn for posts. Pick a post above to see and set its card.</p>
      </section>
    );
  }
  const topicKey = deriveTopic(doc?.metadata ?? item.metadata);
  const topic = topics.find((t) => t.key === topicKey);
  const model = cardModel({
    settings: card,
    title: doc?.title ?? item.title,
    topicLabel: topic?.label ?? topicKey,
    topicColor: topic ? { tone: topic.tone, color: topic.color } : null,
    readingMin: item.reading_min,
    siteUrl: SITE_URL,
    coverUrl: doc?.cover_image ?? null,
    coverFocus: doc?.metadata?.coverFocus,
  });
  // What everyone gets to see. A festival comes and goes with the day it is sent on.
  const world = worldForAll(keptFestivals());
  const fits = shareFits(card.title ?? item.title);
  const changed = JSON.stringify(card) !== JSON.stringify(saved);

  const choose = (layout: SocialLayout) => {
    const quote = layout === "quote" && !card.quote ? (firstQuote(doc?.body_markdown ?? "") ?? undefined) : card.quote;
    setCard({ ...card, layout, quote });
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const stored = await saveSocialCard(item.slug, card);
      setCard(stored);
      setSaved(stored);
    } catch (err) {
      setError(failureReason(err, "Couldn't save the card. Try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section>
      <div className="k-eyebrow" style={{ "--c": "var(--acc)" } as CSSProperties}>
        <span className="dot" />
        Social card
      </div>
      <h3>See the share image before it ships.</h3>
      <div className="at-sc">
        <ScaledCard>
          <SocialCardArt model={model} scene={world && `/festivals/${world}-share.png`} />
        </ScaledCard>
        <div className="at-sc-form">
          <div className="k-fld">
            <span className="k-fld-l">Layout</span>
            <div className="k-seg wide">
              {SOCIAL_LAYOUTS.map((layout) => (
                <button
                  key={layout}
                  type="button"
                  className={card.layout === layout ? "on" : ""}
                  disabled={layout === "diagram" && !doc?.cover_image}
                  data-tip={layout === "diagram" && !doc?.cover_image ? "Needs a cover image" : undefined}
                  onClick={() => choose(layout)}
                >
                  {LAYOUT_LABEL[layout]}
                </button>
              ))}
            </div>
          </div>
          <div className="k-fld">
            <label htmlFor="at-og-title">Title override</label>
            <input {...fieldProps("text")}
              id="at-og-title"
              className="k-inp"
              maxLength={CARD_TITLE_MAX}
              placeholder={item.title}
              value={card.title ?? ""}
              onChange={(e) => setCard({ ...card, title: e.target.value || undefined })}
            />
          </div>
          {card.layout === "quote" && (
            <div className="k-fld">
              <label htmlFor="at-og-quote">Quote</label>
              <textarea {...areaProps("text")}
                id="at-og-quote"
                className="k-inp at-sc-quote"
                rows={3}
                maxLength={CARD_QUOTE_MAX}
                placeholder="A line from the post"
                value={card.quote ?? ""}
                onChange={(e) => setCard({ ...card, quote: e.target.value || undefined })}
              />
            </div>
          )}
          <div className="at-sc-chips">
            <span className={`k-chip sm${fits.x ? " on" : ""}`} style={{ "--c": fits.x ? "var(--grn)" : "var(--warn)" } as CSSProperties}>
              {fits.x ? "✓ fits X" : "too long for X"}
            </span>
            <span
              className={`k-chip sm${fits.linkedin ? " on" : ""}`}
              style={{ "--c": fits.linkedin ? "var(--grn)" : "var(--warn)" } as CSSProperties}
            >
              {fits.linkedin ? "✓ fits LinkedIn" : "too long for LinkedIn"}
            </span>
          </div>
          {error && <ErrorNote>{error}</ErrorNote>}
          <button
            className="k-btn xs"
            type="button"
            disabled={!changed || saving || (card.layout === "quote" && !card.quote?.trim())}
            onClick={() => void save()}
          >
            {saving ? "Saving…" : changed ? "Save card" : "Saved"}
          </button>
        </div>
      </div>
    </section>
  );
}

/** Shows the full-size card scaled to the column's width. */
function ScaledCard({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);

  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const observer = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / CARD_WIDTH));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className="at-og" aria-label="Share image preview" role="img">
      <div className="at-og-in" style={{ transform: `scale(${scale})` }}>
        {children}
      </div>
    </div>
  );
}
