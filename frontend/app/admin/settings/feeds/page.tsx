"use client";

import { useCallback, useEffect, useState } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import ResetSection from "../../../../components/admin/settings/ResetSection";
import { useSettingsDraft } from "../../../../components/admin/settings/draft";
import { Segmented, Switch } from "../../../../components/admin/settings/controls";
import { countChanges, isChanged } from "../../../../lib/admin/settingsDraft";
import { failureReason } from "../../../../lib/admin/client";
import { DEFAULT_FEED_SETTINGS, type FeedContent, type FeedItems, type FeedSettings } from "../../../../lib/feedSettings";
import { fetchFeedSettings, saveFeedSettings } from "../../../../lib/siteTheme";

const CONTENT: { value: FeedContent; label: string }[] = [
  { value: "summary", label: "Summary" },
  { value: "full", label: "Full text" },
];
const ITEMS: { value: FeedItems; label: string }[] = [
  { value: "20", label: "20" },
  { value: "50", label: "50" },
  { value: "100", label: "100" },
  { value: "all", label: "All" },
];

/** Settings → Feeds (docs/redesign board 27, M211). */
export default function FeedsSettingsPage() {
  const [saved, setSaved] = useState<FeedSettings>(DEFAULT_FEED_SETTINGS);
  const [draft, setDraft] = useState<FeedSettings>(DEFAULT_FEED_SETTINGS);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    void fetchFeedSettings().then((value) => {
      setSaved(value);
      setDraft(value);
    });
  }, []);
  useEffect(reload, [reload]);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await saveFeedSettings(draft);
      setSaved(draft);
    } catch (err) {
      setError(failureReason(err, "not saved"));
    } finally {
      setSaving(false);
    }
  }

  useSettingsDraft({
    changes: countChanges(saved, draft),
    saving,
    error,
    onSave: save,
    onDiscard: () => setDraft(saved),
  });

  const reset = <K extends keyof FeedSettings>(key: K) => setDraft((current) => ({ ...current, [key]: saved[key] }));

  return (
    <SettingsFrame section="feeds">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>What a feed carries</span>
        </h5>
        <SettingField
          id="feed-content"
          label="Each item shows"
          help="Summary sends the post's summary and a link. Full text sends the whole article, so a reader app shows it without opening the site."
          changed={isChanged(saved, draft, "content")}
          onReset={() => reset("content")}
        >
          <Segmented value={draft.content} options={CONTENT} label="Each item shows" onChange={(content) => setDraft((c) => ({ ...c, content }))} />
        </SettingField>
        <SettingField
          id="feed-items"
          label="Newest items per feed"
          help="A feed lists this many of the newest posts. All lists every published post."
          changed={isChanged(saved, draft, "items")}
          onReset={() => reset("items")}
        >
          <Segmented value={draft.items} options={ITEMS} label="Newest items per feed" onChange={(items) => setDraft((c) => ({ ...c, items }))} />
        </SettingField>
      </section>
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Topic and series feeds</span>
        </h5>
        <SettingField
          id="feed-topics"
          label="Every topic and series has its own feed"
          help="Off removes them: their addresses stop answering and the Follow page lists only Everything, TIL and Changelog. Readers already subscribed to one stop getting updates."
          changed={isChanged(saved, draft, "topic_feeds")}
          onReset={() => reset("topic_feeds")}
        >
          <Switch on={draft.topic_feeds} label="Every topic and series has its own feed" onChange={(topic_feeds) => setDraft((c) => ({ ...c, topic_feeds }))} />
        </SettingField>
      </section>
      <ResetSection section="feeds" name="Feeds" onDone={reload} />
    </SettingsFrame>
  );
}
