"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import { SaveState, Switch } from "../../../../components/admin/settings/controls";
import { DEFAULT_SITE_PROFILE, fetchSiteProfile, saveSiteProfile, type SiteProfile } from "../../../../lib/siteProfile";

/**
 * Settings → Analytics and comments. The boards draw this section only as a rail row,
 * so the panel shows what is really configurable here: comments on or off, and how
 * long the first-party analytics keep their rows.
 */
export default function CommentsSettingsPage() {
  const [profile, setProfile] = useState<SiteProfile>(DEFAULT_SITE_PROFILE);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetchSiteProfile().then(setProfile);
  }, []);

  // One switch, so it saves as it flips rather than waiting on a save button.
  async function setComments(on: boolean) {
    const next = { ...profile, comments_enabled: on };
    setProfile(next);
    setSaving(true);
    setError(null);
    try {
      await saveSiteProfile(next);
    } catch {
      setProfile(profile);
      setError("not saved");
    } finally {
      setSaving(false);
    }
  }

  return (
    <SettingsFrame section="comments">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Comments</span>
          <SaveState dirty={false} saving={saving} error={error} onSave={() => undefined} />
        </h5>
        <div className="set-row">
          <div>
            <b>Readers can comment</b>
            <small>A comment box under every post. New comments wait for you in the comment queue.</small>
          </div>
          <Switch on={profile.comments_enabled} label="Readers can comment" onChange={(on) => void setComments(on)} />
        </div>
        <span className="k-help">
          Bots are caught by a hidden field: a filled one is accepted and quietly dropped.{" "}
          <Link href="/admin/comments">Open the comment queue</Link>
        </span>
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
