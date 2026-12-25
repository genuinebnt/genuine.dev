"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { adminGet, adminList } from "../../../lib/admin/client";
import type { AdminItem } from "../../../lib/admin/types";
import { buildVoiceSample, MIN_SAMPLE_POSTS, proseFromMarkdown, readVoiceSample, sampleIsUsable, usual, writeVoiceSample, type VoiceSample } from "../../../lib/editor/voice";
import { plural } from "../../../lib/plural";
import SettingField from "./SettingField";
import ErrorNote from "../../ui/ErrorNote";
import LineIcon from "../../ui/LineIcon";
import { RowsWaiting } from "@/components/ui/Skeleton";

/** More posts than this is a slow read for little gain; the newest ones are the voice the author has now. */
const MAX_POSTS = 24;

const one = (value: number) => (Math.round(value * 10) / 10).toString();

/**
 * Settings → AI → Your voice (board "Settings · AI · voice"): the posts the author wrote are measured in this browser and only the
 * numbers and the posts' addresses are kept. The "Drift from my voice" switch above uses them; it stays off until there are
 * three or more posts in the sample.
 */
export function VoicePanel({ onChange }: { onChange: () => void }) {
  const [sample, setSample] = useState<VoiceSample | null>(() => readVoiceSample());
  const [choosing, setChoosing] = useState(false);
  const [posts, setPosts] = useState<AdminItem[] | null>(null);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!choosing || posts) return;
    adminList().then(
      (items) => setPosts(items.filter((item) => item.kind === "post" && item.status === "published").sort((a, b) => (b.published_at ?? "").localeCompare(a.published_at ?? "")).slice(0, MAX_POSTS)),
      () => setError("The post list did not load. Nothing was changed."),
    );
  }, [choosing, posts]);

  const measure = async (slugs: string[]) => {
    setBusy(true);
    setError(null);
    try {
      const bodies: Record<string, string[]> = {};
      for (const slug of slugs) bodies[slug] = proseFromMarkdown((await adminGet(slug)).body_markdown);
      const built = buildVoiceSample(bodies, new Date().toISOString());
      if (!built) {
        setError("None of those posts has a paragraph long enough to measure. Pick posts with longer paragraphs.");
        return;
      }
      writeVoiceSample(built);
      setSample(built);
      setChoosing(false);
      onChange();
    } catch {
      setError("A post could not be read. The sample was not changed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="ly-pn set-pn" aria-label="Your voice">
      <h5 className="ly-pnh">
        <span>Your voice</span>
      </h5>
      <SettingField
        id="voice-sample"
        label="Voice sample"
        help={sample ? `Built from ${plural(sample.posts.length, "post")} you wrote (${sample.words.toLocaleString()} words). Only these numbers and the post addresses are kept, in this browser.` : `No sample yet. Choose ${MIN_SAMPLE_POSTS} or more posts you wrote; drift stays off until then.`}
        wide
      >
        {sample && (
          <div className="ly-kv" style={{ fontSize: 12.5 }}>
            <div>
              <span>Sentence length</span>
              <b>{usual(sample).split(" and ")[0]} words</b>
            </div>
            <div>
              <span>Grade</span>
              <b>{usual(sample).split(" and ")[1]}</b>
            </div>
            <div>
              <span>First person</span>
              <b>{one(sample.firstPerson)} per 100 words</b>
            </div>
            <div>
              <span>Hedges</span>
              <b>{one(sample.hedges)} per 100 words</b>
            </div>
          </div>
        )}
        <div className="k-ai-acts">
          <button type="button" className="k-btn sm" disabled={busy} onClick={() => setChoosing((open) => !open)}>
            Choose posts
          </button>
          {sample && (
            <button type="button" className="k-btn sm" disabled={busy} onClick={() => void measure(sample.posts)}>
              {busy ? "Measuring…" : "Measure again"}
            </button>
          )}
          {sample && !sampleIsUsable(sample) && <span className="k-help">Too small for drift: it needs {MIN_SAMPLE_POSTS} posts with enough long paragraphs.</span>}
        </div>
        {choosing && (
          <div className="set-posts">
            {posts === null && !error && <RowsWaiting of="your published posts" count={2} height={26} />}
            {posts?.length === 0 && <span className="k-help">No published posts yet to measure.</span>}
            <div className="k-chips" role="group" aria-label="Posts to measure">
              {posts?.map((post) => (
                <button
                  key={post.slug}
                  type="button"
                  className="k-chip sm"
                  aria-pressed={picked.has(post.slug)}
                  style={picked.has(post.slug) ? ({ "--c": "var(--vio)" } as CSSProperties) : undefined}
                  onClick={() =>
                    setPicked((current) => {
                      const next = new Set(current);
                      if (!next.delete(post.slug)) next.add(post.slug);
                      return next;
                    })
                  }
                >
                  <span>
                    {picked.has(post.slug) && <LineIcon name="check" size={12} />}{" "}
                    {post.title}
                  </span>
                </button>
              ))}
            </div>
            {posts && posts.length > 0 && (
              <button type="button" className="k-btn go sm" disabled={busy || picked.size === 0} onClick={() => void measure([...picked])}>
                {busy ? "Measuring…" : `Measure ${plural(picked.size, "post")}`}
              </button>
            )}
          </div>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}
      </SettingField>
    </section>
  );
}
