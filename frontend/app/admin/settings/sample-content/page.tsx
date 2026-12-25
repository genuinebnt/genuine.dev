"use client";

import { useCallback, useEffect, useState } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import { Switch } from "../../../../components/admin/settings/controls";
import { failureReason } from "../../../../lib/admin/client";
import {
  getSampleContent,
  previewHidingSampleContent,
  setSampleContent,
  type SampleContentImpact,
  type SampleContentOverview,
} from "../../../../lib/admin/contentSafety";
import { useSiteChanges } from "../../../../hooks/useSiteChanges";

/**
 * Settings → Sample content (docs/redesign `SampleContent`): the demo posts, wiki, series and
 * fake activity can be switched off to see only the owner's writing, and back on at any time.
 * Hiding is previewed first with counts; nothing changes until it is confirmed.
 */
export default function SampleContentSettingsPage() {
  const [overview, setOverview] = useState<SampleContentOverview | null>(null);
  const [impact, setImpact] = useState<SampleContentImpact | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => void getSampleContent().then(setOverview).catch(() => setError("The sample content could not be read. Reload the page to try again.")), []);
  useEffect(load, [load]);
  useSiteChanges(["settings", "documents"], load);

  async function apply(enabled: boolean) {
    setBusy(true);
    setError(null);
    try {
      setOverview(await setSampleContent(enabled));
      setImpact(null);
    } catch (err) {
      setError(failureReason(err, "That was not changed. Try again."));
    } finally {
      setBusy(false);
    }
  }

  async function switchTo(enabled: boolean) {
    if (enabled) return apply(true);
    setError(null);
    try {
      setImpact(await previewHidingSampleContent());
    } catch (err) {
      setError(failureReason(err, "The preview did not load. Try again."));
    }
  }

  const shown = overview?.enabled ?? true;
  const kept = impact?.adopted ?? [];

  return (
    <SettingsFrame
      section="sample-content"
      tiles={[
        { label: "Sample", value: shown ? "Shown" : "Hidden", small: `${overview?.sample_documents ?? 0} items`, hot: shown, color: "var(--acc)" },
        { label: "Yours", value: String(overview?.owner_documents ?? 0), small: "posts, wiki, notes" },
      ]}
      aside={
        <section className="ly-pn">
          <h5 className="ly-pnh">
            <span>What counts as sample</span>
          </h5>
          <div className="ly-kv" style={{ fontSize: 12.5 }}>
            <div>
              <span>Marked sample</span>
              <b>{overview?.sample_documents ?? 0}</b>
            </div>
            <div>
              <span>Yours</span>
              <b>{overview?.owner_documents ?? 0}</b>
            </div>
          </div>
          <span className="k-help">A sample item becomes yours the moment you edit it.</span>
        </section>
      }
    >
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Sample content</span>
        </h5>
        <SettingField
          id="show-sample"
          label="Show the sample posts, wiki and activity"
          help="The demo writing, wiki books, series and fake traffic the site ships with. Turn it off to see only your own work; turn it back on any time. Your posts are never touched."
          error={error}
        >
          <Switch on={shown} label="Show sample content" disabled={busy || !overview} onChange={(on) => void switchTo(on)} />
        </SettingField>
        {overview && !overview.decided && (
          <div className="callout callout-info">
            <div className="ctitle">choose once</div>
            <p>You have not chosen yet, so the sample stays on. Pick on or off to dismiss this note.</p>
            <div className="set-actions" style={{ marginBlockStart: 10 }}>
              <button className="set-btn" type="button" disabled={busy} onClick={() => void apply(true)}>
                Keep sample content
              </button>
            </div>
          </div>
        )}
      </section>

      {impact && (
        <section className="ly-pn set-pn">
          <h5 className="ly-pnh">
            <span>Hide sample content?</span>
            <span className="set-sub">preview · nothing changed yet</span>
          </h5>
          <div>
            <CountRow label="Posts" value={impact.posts} />
            <CountRow label="Wiki chapters" value={impact.wiki_chapters} />
            <CountRow label="TIL notes" value={impact.til_notes} />
            <CountRow label="Series" value={impact.series} />
            <CountRow label="Demo views, comments, likes, alerts" value={impact.demo_activity_rows} />
          </div>
          {kept.length > 0 && (
            <div className="callout callout-tip">
              <div className="ctitle">kept</div>
              <p>
                {kept.length} sample {kept.length === 1 ? "item stays" : "items stay"} because a reader commented or
                reacted: {kept.map((item) => item.title).join(", ")}. {kept.length === 1 ? "It becomes" : "They become"} yours.
              </p>
            </div>
          )}
          <div className="callout callout-note">
            <div className="ctitle">also</div>
            <p>
              Sample articles leave Home&apos;s featured list and the series. Anything you edited stays as it is. Turning sample
              content back on restores the rest, and any slug you use yourself keeps your version.
            </p>
          </div>
          <div className="set-actions">
            <button className="set-btn" type="button" onClick={() => setImpact(null)}>
              Cancel
            </button>
            <button className="set-btn bad" type="button" disabled={busy} onClick={() => void apply(false)}>
              Hide sample content
            </button>
          </div>
        </section>
      )}
    </SettingsFrame>
  );
}

function CountRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="set-count">
      <span>{label}</span>
      <b>{value.toLocaleString()}</b>
    </div>
  );
}
