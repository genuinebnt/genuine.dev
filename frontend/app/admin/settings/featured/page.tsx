"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { useSortable } from "../../../../hooks/useSortable";
import { moveEntry } from "../../../../lib/sortable";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import { FeaturedPreview } from "../../../../components/admin/settings/FeaturedPreview";
import SettingField from "../../../../components/admin/settings/SettingField";
import { useSettingsForm } from "../../../../components/admin/settings/useSettingsForm";
import { lookOf, topicLooks, type TopicLooks } from "../../../../components/home/topics";
import GhostCard from "../../../../components/ai/GhostCard";
import EmptyState from "../../../../components/ui/EmptyState";
import IconButton from "../../../../components/ui/IconButton";
import { Typeahead } from "../../../../components/ui/Typeahead";
import { failureReason } from "../../../../lib/admin/client";
import { featuredSource } from "../../../../lib/admin/suggestions";
import { useSuggestions } from "../../../../lib/admin/useSuggestions";
import { getPosts, type PostItem } from "../../../../lib/api";
import { withDefaultCovers } from "../../../../lib/cover/defaults";
import { MAX_FEATURED, fetchFeatured, saveFeatured, slotName } from "../../../../lib/featured";
import { fetchTopics } from "../../../../lib/topic";
import { useSiteChanges } from "../../../../hooks/useSiteChanges";
import { useAdopt } from "../../../../hooks/useAdopt";

const NO_PICKS: string[] = [];
const sameOrder = (a: string[], b: string[]) => a.join() === b.join();

/** Settings → Featured (docs/redesign `Featured`): which articles Home features, and in what order. */
export default function FeaturedSettingsPage() {
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [looks, setLooks] = useState<TopicLooks>({});
  const [query, setQuery] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const { suggestions } = useSuggestions();

  const { saved, draft, setDraft } = useSettingsForm({
    initial: NO_PICKS,
    load: async () => {
      const [allPosts, order, topics] = await Promise.all([getPosts(), fetchFeatured(), fetchTopics()]);
      setPosts(withDefaultCovers(allPosts, topics));
      setLooks(topicLooks(topics));
      return order;
    },
    save: saveFeatured,
    // The order is one answer, so any change to it is one change.
    count: (was, typed) => (sameOrder(was, typed) ? 0 : 1),
    follow: ["settings", "documents"],
  });

  const bySlug = useMemo(() => new Map(posts.map((p) => [p.slug, p])), [posts]);
  const candidates = useMemo(
    () => posts.filter((p) => !draft.includes(p.slug)).map((p) => ({ value: p.title, detail: p.slug })),
    [posts, draft],
  );
  const full = draft.length >= MAX_FEATURED;
  const ghost = suggestions.featured && !full && !draft.includes(suggestions.featured.slug) && bySlug.has(suggestions.featured.slug) ? suggestions.featured : null;

  function move(from: number, to: number) {
    setDraft((current) => moveEntry(current, from, to));
  }
  const sortable = useSortable(move);

  function add(title: string) {
    const post = posts.find((p) => p.title === title.trim());
    if (!post || full || draft.includes(post.slug)) return;
    setDraft([...draft, post.slug]);
    setQuery("");
  }

  // The handle also takes arrow keys, so the order is reachable without a pointer.
  function onHandleKey(event: KeyboardEvent, index: number) {
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      move(index, index + (event.key === "ArrowUp" ? -1 : 1));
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
        </h5>
        <SettingField
          id="order"
          label="Order"
          help="Move an article up or down; the first is the lead."
          wide
          changed={!sameOrder(saved, draft)}
          onReset={() => setDraft(saved)}
        >
          {draft.length === 0 ? (
            <EmptyState
              title="Nothing picked"
              text="Home shows your four newest posts until you pick some."
              action={
                <button type="button" className="set-btn" onClick={() => picker.current?.focus()}>
                  Add an article
                </button>
              }
            />
          ) : (
            <div ref={sortable} className="set-list">
              {draft.map((slug, index) => {
                const post = bySlug.get(slug);
                const look = post ? lookOf(post, looks) : null;
                const name = post?.title ?? slug;
                return (
                  <div
                    key={slug}
                    className={`set-li fp${post ? "" : " gone"}`}
                    style={{ "--c": look?.color ?? "var(--dim)" } as CSSProperties}
                    data-sortable
                  >
                    <button type="button" className="h" data-grip aria-label={`Move ${name}, use the arrow keys`} onKeyDown={(e) => onHandleKey(e, index)}>
                      ⋮⋮
                    </button>
                    <span className={`tg${index < 4 ? " on" : ""}`}>{slotName(index)}</span>
                    <span className="tt">
                      {post ? post.title : `${slug} (not published)`}
                      {look && <span className="k-cap">{look.label}</span>}
                    </span>
                    <span className="fp-mv">
                      {index > 0 && (
                        <IconButton size="sm" className="up" label={`Move ${name} up`} onClick={() => move(index, index - 1)}>
                          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="m4 10 4-4 4 4" />
                          </svg>
                        </IconButton>
                      )}
                      {index < draft.length - 1 && (
                        <IconButton size="sm" className="down" label={`Move ${name} down`} onClick={() => move(index, index + 1)}>
                          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="m4 6 4 4 4-4" />
                          </svg>
                        </IconButton>
                      )}
                    </span>
                    <IconButton size="sm" label={`Remove ${name} from Home`} onClick={() => setDraft(draft.filter((s) => s !== slug))}>
                      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                        <path d="m4.5 4.5 7 7m0-7-7 7" />
                      </svg>
                    </IconButton>
                  </div>
                );
              })}
            </div>
          )}
        </SettingField>
        <SettingField id="add-article" label="Add an article" labelFor="featured-add" help={`Up to ${MAX_FEATURED} articles.`} wide>
          <Typeahead
            id="featured-add"
            ref={picker}
            className="k-inp"
            placeholder={full ? `Up to ${MAX_FEATURED} articles` : "Search your published posts…"}
            aria-label="Add a featured article"
            value={query}
            onChange={setQuery}
            onSubmit={add}
            items={candidates}
            disabled={full}
          />
          {ghost && <GhostCard title={ghost.title} source={featuredSource(ghost)} onTake={() => setDraft([...draft, ghost.slug])} />}
        </SettingField>
      </section>
    </SettingsFrame>
  );
}
