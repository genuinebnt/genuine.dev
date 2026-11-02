"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type CSSProperties, type KeyboardEvent } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import { FeaturedPreview } from "../../../../components/admin/settings/FeaturedPreview";
import { SaveState } from "../../../../components/admin/settings/controls";
import { lookOf, topicLooks, type TopicLooks } from "../../../../components/home/topics";
import { Typeahead } from "../../../../components/ui/Typeahead";
import { failureReason } from "../../../../lib/admin/client";
import { getPosts, type PostItem } from "../../../../lib/api";
import { MAX_FEATURED, fetchFeatured, moveEntry, saveFeatured, slotName } from "../../../../lib/featured";
import { fetchTopics } from "../../../../lib/topic";

/** Settings → Featured (docs/redesign `Featured`): which articles Home features, and in what order. */
export default function FeaturedSettingsPage() {
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [looks, setLooks] = useState<TopicLooks>({});
  const [saved, setSaved] = useState<string[]>([]);
  const [draft, setDraft] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);

  useEffect(() => {
    void Promise.all([getPosts(), fetchFeatured(), fetchTopics()]).then(([allPosts, order, topics]) => {
      setPosts(allPosts);
      setLooks(topicLooks(topics));
      setSaved(order);
      setDraft(order);
    });
  }, []);

  const bySlug = useMemo(() => new Map(posts.map((p) => [p.slug, p])), [posts]);
  const candidates = useMemo(
    () => posts.filter((p) => !draft.includes(p.slug)).map((p) => ({ value: p.title, detail: p.slug })),
    [posts, draft],
  );
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const full = draft.length >= MAX_FEATURED;

  function move(from: number, to: number) {
    setDraft((current) => moveEntry(current, from, to));
  }

  function add(title: string) {
    const post = posts.find((p) => p.title === title.trim());
    if (!post || full || draft.includes(post.slug)) return;
    setDraft([...draft, post.slug]);
    setQuery("");
  }

  // Dragging needs a mouse; the handle takes arrow keys and the up/down buttons (shown on touch screens) cover phones.
  function onHandleKey(event: KeyboardEvent, index: number) {
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      move(index, index + (event.key === "ArrowUp" ? -1 : 1));
    }
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await saveFeatured(draft);
      setSaved(draft);
    } catch (err) {
      setError(failureReason(err, "not saved"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <SettingsFrame
      section="featured"
      aside={
        <section className="ly-pn set-pn">
          <h5 className="ly-pnh">
            <span>Preview</span>
            <Link href="/#featured">open Home</Link>
          </h5>
          <FeaturedPreview posts={posts} order={draft} looks={looks} />
          <p className="k-help">The first article is the big lead card. With fewer than four picks Home fills the rest with your newest posts.</p>
        </section>
      }
    >
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Featured on Home</span>
          {dirty || saving || error ? (
            <SaveState dirty={dirty} saving={saving} error={error} onSave={() => void save()} />
          ) : (
            <span className="k-cap">{draft.length} picked</span>
          )}
        </h5>
        <div>
          <div className="set-lab" style={{ marginBottom: 8 }}>
            Order · drag to reorder, first is the lead
          </div>
          {draft.length === 0 && <p className="k-help">Nothing picked: Home shows your four newest posts.</p>}
          {draft.map((slug, index) => {
            const post = bySlug.get(slug);
            const look = post ? lookOf(post, looks) : null;
            return (
              <div
                key={slug}
                className={`fp-row${dragged === index ? " dragging" : ""}${over === index && dragged !== index ? " over" : ""}${post ? "" : " gone"}`}
                style={{ "--c": look?.color ?? "var(--dim)" } as CSSProperties}
                draggable
                onDragStart={() => setDragged(index)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOver(index);
                }}
                onDrop={() => {
                  if (dragged !== null) move(dragged, index);
                  setDragged(null);
                  setOver(null);
                }}
                onDragEnd={() => {
                  setDragged(null);
                  setOver(null);
                }}
              >
                <button
                  type="button"
                  className="h"
                  aria-label={`Move ${post?.title ?? slug}, use the arrow keys`}
                  onKeyDown={(e) => onHandleKey(e, index)}
                >
                  ⋮⋮
                </button>
                <span className={`fp-tag${index < 4 ? " on" : ""}`}>{slotName(index)}</span>
                <span className="fp-title">
                  {post ? post.title : `${slug} (not published)`}
                  {look && <span className="k-cap">{look.label}</span>}
                </span>
                <span className="fp-mv">
                  <button type="button" aria-label={`Move ${post?.title ?? slug} up`} disabled={index === 0} onClick={() => move(index, index - 1)}>
                    ▲
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${post?.title ?? slug} down`}
                    disabled={index === draft.length - 1}
                    onClick={() => move(index, index + 1)}
                  >
                    ▼
                  </button>
                </span>
                <button
                  type="button"
                  className="fp-x"
                  aria-label={`Remove ${post?.title ?? slug} from Home`}
                  onClick={() => setDraft(draft.filter((s) => s !== slug))}
                >
                  ✕
                </button>
              </div>
            );
          })}
        </div>
        <div className="k-fld">
          <span className="set-lab">Add an article</span>
          <Typeahead
            className="k-inp"
            placeholder={full ? `Up to ${MAX_FEATURED} articles` : "Search your published posts…"}
            aria-label="Add a featured article"
            value={query}
            onChange={setQuery}
            onSubmit={add}
            items={candidates}
            disabled={full}
          />
        </div>
      </section>
    </SettingsFrame>
  );
}
