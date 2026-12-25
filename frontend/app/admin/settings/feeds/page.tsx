"use client";

import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import ResetSection from "../../../../components/admin/settings/ResetSection";
import { useSettingsForm } from "../../../../components/admin/settings/useSettingsForm";
import { Switch } from "../../../../components/admin/settings/controls";
import Segmented from "../../../../components/ui/Segmented";
import { DEFAULT_FEED_SETTINGS, type FeedContent, type FeedItems } from "../../../../lib/feedSettings";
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
  const { draft, set, field, reload } = useSettingsForm({ initial: DEFAULT_FEED_SETTINGS, load: fetchFeedSettings.stored, save: saveFeedSettings });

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
          {...field("content")}
        >
          <Segmented value={draft.content} options={CONTENT} label="Each item shows" onChange={(content) => set("content", content)} />
        </SettingField>
        <SettingField
          id="feed-items"
          label="Newest items per feed"
          help="A feed lists this many of the newest posts. All lists every published post."
          {...field("items")}
        >
          <Segmented value={draft.items} options={ITEMS} label="Newest items per feed" onChange={(items) => set("items", items)} />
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
          {...field("topic_feeds")}
        >
          <Switch on={draft.topic_feeds} label="Every topic and series has its own feed" onChange={(topic_feeds) => set("topic_feeds", topic_feeds)} />
        </SettingField>
      </section>
      <ResetSection section="feeds" name="Feeds" onDone={reload} />
    </SettingsFrame>
  );
}
