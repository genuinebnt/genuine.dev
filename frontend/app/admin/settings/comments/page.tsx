"use client";

import { useEffect, useState } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import { useSettingsDraft } from "../../../../components/admin/settings/draft";
import { Switch } from "../../../../components/admin/settings/controls";
import { countChanges, isChanged } from "../../../../lib/admin/settingsDraft";
import { DEFAULT_SITE_PROFILE, fetchSiteProfile, saveSiteProfile, type SiteProfile } from "../../../../lib/siteProfile";

/**
 * Settings → Analytics and comments. The boards draw this section only as a rail row,
 * so the panel shows what is really configurable here: comments on or off, and how
 * long the first-party analytics keep their rows.
 */
export default function CommentsSettingsPage() {
  const [saved, setSaved] = useState<SiteProfile>(DEFAULT_SITE_PROFILE);
  const [profile, setProfile] = useState<SiteProfile>(DEFAULT_SITE_PROFILE);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetchSiteProfile().then((value) => {
      setSaved(value);
      setProfile(value);
    });
  }, []);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await saveSiteProfile(profile);
      setSaved(profile);
    } catch {
      setError("not saved");
    } finally {
      setSaving(false);
    }
  }

  useSettingsDraft({
    changes: countChanges(saved, profile),
    saving,
    error,
    onSave: save,
    onDiscard: () => setProfile(saved),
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
        <span className="k-help">Bots are caught by a hidden field: a filled one is accepted and quietly dropped.</span>
      </section>
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Analytics</span>
        </h5>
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
