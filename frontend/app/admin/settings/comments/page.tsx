"use client";

import { useEffect, useState } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import { useSettingsDraft } from "../../../../components/admin/settings/draft";
import { Segmented, Switch } from "../../../../components/admin/settings/controls";
import { countChanges, isChanged } from "../../../../lib/admin/settingsDraft";
import { DEFAULT_ANALYTICS_RULES, readRuleSentence, type AnalyticsRules } from "../../../../lib/analyticsRules";
import { fetchAnalyticsRules, saveAnalyticsRules } from "../../../../lib/siteTheme";
import { DEFAULT_SITE_PROFILE, fetchSiteProfile, saveSiteProfile, type SiteProfile } from "../../../../lib/siteProfile";

/**
 * Settings → Analytics and comments. The boards draw this section only as a rail row,
 * so the panel shows what is really configurable here: comments on or off, and how
 * long the first-party analytics keep their rows.
 */
export default function CommentsSettingsPage() {
  const [saved, setSaved] = useState<SiteProfile>(DEFAULT_SITE_PROFILE);
  const [profile, setProfile] = useState<SiteProfile>(DEFAULT_SITE_PROFILE);
  const [savedRules, setSavedRules] = useState<AnalyticsRules>(DEFAULT_ANALYTICS_RULES);
  const [rules, setRules] = useState<AnalyticsRules>(DEFAULT_ANALYTICS_RULES);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetchSiteProfile().then((value) => {
      setSaved(value);
      setProfile(value);
    });
  }, []);

  useEffect(() => {
    void fetchAnalyticsRules().then((value) => {
      setSavedRules(value);
      setRules(value);
    });
  }, []);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await saveSiteProfile(profile);
      setSaved(profile);
      await saveAnalyticsRules(rules);
      setSavedRules(rules);
    } catch {
      setError("not saved");
    } finally {
      setSaving(false);
    }
  }

  useSettingsDraft({
    changes: countChanges(saved, profile) + countChanges(savedRules, rules),
    saving,
    error,
    onSave: save,
    onDiscard: () => {
      setProfile(saved);
      setRules(savedRules);
    },
  });

  return (
    <SettingsFrame section="comments">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Comments</span>
        </h5>
        <SettingField
          id="comments-enabled"
          label="Readers can comment"
          help="Comment boxes are paused for now, until GitHub Discussions take over. This switch takes effect when they return."
          changed={isChanged(saved, profile, "comments_enabled")}
          onReset={() => setProfile((current) => ({ ...current, comments_enabled: saved.comments_enabled }))}
        >
          <Switch
            on={profile.comments_enabled}
            label="Readers can comment"
            onChange={(on) => setProfile((current) => ({ ...current, comments_enabled: on }))}
          />
        </SettingField>
        <SettingField
          id="comments-hold"
          label="New comments wait for my approval"
          help="A comment is saved at once, but readers see it only after you approve it on Comments. The commenter is told so in place. Turn this off to show comments as they arrive."
          changed={isChanged(saved, profile, "comments_hold")}
          onReset={() => setProfile((current) => ({ ...current, comments_hold: saved.comments_hold }))}
        >
          <Switch
            on={profile.comments_hold}
            label="New comments wait for my approval"
            onChange={(on) => setProfile((current) => ({ ...current, comments_hold: on }))}
          />
        </SettingField>
        <span className="k-help">Bots are caught by a hidden field: a filled one is accepted and quietly dropped.</span>
      </section>
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Analytics</span>
        </h5>
        <SettingField
          id="analytics-skip-owner"
          label="Leave out my own visits"
          help="While you are signed in on a browser, its page views are not counted. Other readers are counted as before."
          changed={isChanged(savedRules, rules, "skip_owner_visits")}
          onReset={() => setRules((current) => ({ ...current, skip_owner_visits: savedRules.skip_owner_visits }))}
        >
          <Switch
            on={rules.skip_owner_visits}
            label="Leave out my own visits"
            onChange={(on) => setRules((current) => ({ ...current, skip_owner_visits: on }))}
          />
        </SettingField>
        <SettingField
          id="analytics-read-depth"
          label="A read is a view that got this far"
          help="How much of the page the reader scrolled. Reads are counted when the view closes, so changing this re-counts the figures already stored."
          changed={isChanged(savedRules, rules, "read_depth")}
          onReset={() => setRules((current) => ({ ...current, read_depth: savedRules.read_depth }))}
        >
          <Segmented
            value={rules.read_depth}
            label="How far a read must get"
            options={[
              { value: "50", label: "Halfway" },
              { value: "75", label: "Three quarters" },
              { value: "100", label: "The end" },
            ]}
            onChange={(read_depth) => setRules((current) => ({ ...current, read_depth }))}
          />
        </SettingField>
        <SettingField
          id="analytics-read-seconds"
          label="and stayed at least"
          help={`${readRuleSentence(rules)}. Time alone never makes a read; the page must also have been scrolled that far.`}
          changed={isChanged(savedRules, rules, "read_seconds")}
          onReset={() => setRules((current) => ({ ...current, read_seconds: savedRules.read_seconds }))}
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
            onChange={(read_seconds) => setRules((current) => ({ ...current, read_seconds }))}
          />
        </SettingField>
        <SettingField
          id="analytics-live-view"
          label="Live view"
          help="Readers now, the last half hour and the live feed on the Readers view. Off, the page shows only what it fetched and opens no live connection."
          changed={isChanged(savedRules, rules, "live_view")}
          onReset={() => setRules((current) => ({ ...current, live_view: savedRules.live_view }))}
        >
          <Switch on={rules.live_view} label="Live view" onChange={(on) => setRules((current) => ({ ...current, live_view: on }))} />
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
