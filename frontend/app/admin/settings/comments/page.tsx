"use client";

import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import { useSettingsForm } from "../../../../components/admin/settings/useSettingsForm";
import { Switch } from "../../../../components/admin/settings/controls";
import Segmented from "../../../../components/ui/Segmented";
import { countPartChanges, isChanged, rebaseParts } from "../../../../lib/admin/settingsDraft";
import { DEFAULT_ANALYTICS_RULES, readRuleSentence, type AnalyticsRules } from "../../../../lib/analyticsRules";
import { fetchAnalyticsRules, saveAnalyticsRules } from "../../../../lib/siteTheme";
import { DEFAULT_SITE_PROFILE, fetchSiteProfile, saveSiteProfile, type SiteProfile } from "../../../../lib/siteProfile";

/**
 * Settings → Analytics and comments. The boards draw this section only as a rail row,
 * so the panel shows what is really configurable here: comments on or off, and how
 * long the first-party analytics keep their rows.
 */
export default function CommentsSettingsPage() {
  const { saved, draft: { profile, rules }, setDraft } = useSettingsForm({
    initial: { profile: DEFAULT_SITE_PROFILE, rules: DEFAULT_ANALYTICS_RULES },
    load: () => Promise.all([fetchSiteProfile.stored(), fetchAnalyticsRules.stored()]).then(([profile, rules]) => ({ profile, rules })),
    save: async ({ profile, rules }) => {
      await saveSiteProfile(profile);
      await saveAnalyticsRules(rules);
    },
    count: countPartChanges,
    rebase: rebaseParts,
  });
  const setProfile = (patch: Partial<SiteProfile>) => setDraft((current) => ({ ...current, profile: { ...current.profile, ...patch } }));
  const setRules = (patch: Partial<AnalyticsRules>) => setDraft((current) => ({ ...current, rules: { ...current.rules, ...patch } }));
  const rule = (key: keyof AnalyticsRules) => ({ changed: isChanged(saved.rules, rules, key), onReset: () => setRules({ [key]: saved.rules[key] }) });

  return (
    <SettingsFrame section="comments">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Comments</span>
        </h5>
        <SettingField
          id="comments-enabled"
          label="Readers can comment"
          help="Shows the comments under posts. They are GitHub Discussions, set up in Settings → Site."
          changed={isChanged(saved.profile, profile, "comments_enabled")}
          onReset={() => setProfile({ comments_enabled: saved.profile.comments_enabled })}
        >
          <Switch
            on={profile.comments_enabled}
            label="Readers can comment"
            onChange={(on) => setProfile({ comments_enabled: on })}
          />
        </SettingField>
      </section>
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Analytics</span>
        </h5>
        <SettingField
          id="analytics-skip-owner"
          label="Leave out my own visits"
          help="While you are signed in on a browser, its page views are not counted. Other readers are counted as before."
          {...rule("skip_owner_visits")}
        >
          <Switch
            on={rules.skip_owner_visits}
            label="Leave out my own visits"
            onChange={(on) => setRules({ skip_owner_visits: on })}
          />
        </SettingField>
        <SettingField
          id="analytics-read-depth"
          label="A read is a view that got this far"
          help="How much of the page the reader scrolled. Reads are counted when the view closes, so changing this re-counts the figures already stored."
          {...rule("read_depth")}
        >
          <Segmented
            value={rules.read_depth}
            label="How far a read must get"
            options={[
              { value: "50", label: "Halfway" },
              { value: "75", label: "Three quarters" },
              { value: "100", label: "The end" },
            ]}
            onChange={(read_depth) => setRules({ read_depth })}
          />
        </SettingField>
        <SettingField
          id="analytics-read-seconds"
          label="and stayed at least"
          help={`${readRuleSentence(rules)}. Time alone never makes a read; the page must also have been scrolled that far.`}
          {...rule("read_seconds")}
        >
          <Segmented
            value={rules.read_seconds}
            label="How long a read must last"
            options={[
              { value: "0", label: "Any time" },
              { value: "10", label: "10 s" },
              { value: "30", label: "30 s" },
              { value: "60", label: "60 s" },
            ]}
            onChange={(read_seconds) => setRules({ read_seconds })}
          />
        </SettingField>
        <SettingField
          id="analytics-live-view"
          label="Live view"
          help="Readers now, the last half hour and the live feed on the Readers view. Off, the page shows only what it fetched and opens no live connection."
          {...rule("live_view")}
        >
          <Switch on={rules.live_view} label="Live view" onChange={(on) => setRules({ live_view: on })} />
        </SettingField>
        <div className="ly-kv" style={{ fontSize: 12.5 }}>
          <div>
            <span>Tracker</span>
            <b>first-party, no cookies</b>
          </div>
          <div>
            <span>Visitor addresses</span>
            <b>masked before storing</b>
          </div>
          <div>
            <span>Kept for</span>
            <b>90 days</b>
          </div>
        </div>
      </section>
    </SettingsFrame>
  );
}
