"use client";

import { areaProps } from "@/lib/fieldKinds";
import { useCallback, useEffect, useState } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import ResetSection from "../../../../components/admin/settings/ResetSection";
import { useSettingsDraft } from "../../../../components/admin/settings/draft";
import { Segmented, Switch } from "../../../../components/admin/settings/controls";
import { DateTimeField } from "../../../../components/ui/DateTimeField";
import { countChanges, isChanged } from "../../../../lib/admin/settingsDraft";
import { failureReason } from "../../../../lib/admin/client";
import { useAdopt } from "../../../../hooks/useAdopt";
import { useSiteChanges } from "../../../../hooks/useSiteChanges";
import {
  DEFAULT_SITE_NOTICE,
  NOTICE_LIMIT,
  endToField,
  fetchSiteNotice,
  fieldToEnd,
  saveSiteNotice,
  type NoticeTone,
  type SiteNotice,
} from "../../../../lib/siteNotice";

const TONES: { value: NoticeTone; label: string }[] = [
  { value: "info", label: "Info" },
  { value: "warning", label: "Warning" },
];

/** Settings → Site notice (docs/redesign board 27, M214). */
export default function SiteNoticeSettingsPage() {
  const [saved, setSaved] = useState<SiteNotice>(DEFAULT_SITE_NOTICE);
  const [draft, setDraft] = useState<SiteNotice>(DEFAULT_SITE_NOTICE);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const adopt = useAdopt(saved, setSaved, setDraft);
  useSiteChanges(["settings"], () => fetchSiteNotice().then(adopt));
  const reload = useCallback(() => {
    void fetchSiteNotice().then((value) => {
      setSaved(value);
      setDraft(value);
    });
  }, []);
  useEffect(reload, [reload]);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await saveSiteNotice(draft);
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

  const reset = <K extends keyof SiteNotice>(key: K) => setDraft((current) => ({ ...current, [key]: saved[key] }));

  return (
    <SettingsFrame section="notice">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Notice bar</span>
        </h5>
        <SettingField
          id="notice-enabled"
          label="Show a notice"
          help="A slim bar under the header of every public page. A reader can close it; it comes back only when you change what it says."
          changed={isChanged(saved, draft, "enabled")}
          onReset={() => reset("enabled")}
        >
          <Switch on={draft.enabled} label="Show a notice" onChange={(enabled) => setDraft((c) => ({ ...c, enabled }))} />
        </SettingField>
        <SettingField
          id="notice-message"
          label="What it says"
          help={`${draft.message.length} of ${NOTICE_LIMIT} characters. Plain text.`}
          wide
          changed={isChanged(saved, draft, "message")}
          onReset={() => reset("message")}
        >
          <textarea
            {...areaProps("text")}
            className="k-inp set-area"
            rows={2}
            maxLength={NOTICE_LIMIT}
            aria-label="What the notice says"
            placeholder="Moving servers tonight. Reading still works."
            value={draft.message}
            onChange={(event) => setDraft((c) => ({ ...c, message: event.target.value }))}
          />
        </SettingField>
        <SettingField
          id="notice-ends"
          label="Hide it after"
          help="It goes away by itself at this moment, in your time zone. Leave it empty to keep it until you switch it off."
          changed={isChanged(saved, draft, "ends_at")}
          onReset={() => reset("ends_at")}
        >
          <span className="set-inline">
            <DateTimeField ariaLabel="Hide the notice after" value={endToField(draft.ends_at)} onChange={(value) => setDraft((c) => ({ ...c, ends_at: fieldToEnd(value) }))} />
            {draft.ends_at !== null && (
              <button type="button" className="k-btn" onClick={() => setDraft((c) => ({ ...c, ends_at: null }))}>
                No end
              </button>
            )}
          </span>
        </SettingField>
        <SettingField id="notice-tone" label="Tone" help="Warning is tinted with the warning colour, for something readers should not miss." changed={isChanged(saved, draft, "tone")} onReset={() => reset("tone")}>
          <Segmented value={draft.tone} options={TONES} label="Tone" onChange={(tone) => setDraft((c) => ({ ...c, tone }))} />
        </SettingField>
      </section>
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>While a deploy runs</span>
        </h5>
        <SettingField
          id="notice-read-only"
          label="Read-only while a deploy runs"
          help="New posts, edits and settings wait with a plain message until the deploy ends. Readers are unaffected. Needs the deploy agent (Settings → Deploy); without it nothing is held."
          changed={isChanged(saved, draft, "read_only_during_deploy")}
          onReset={() => reset("read_only_during_deploy")}
        >
          <Switch on={draft.read_only_during_deploy} label="Read-only while a deploy runs" onChange={(read_only_during_deploy) => setDraft((c) => ({ ...c, read_only_during_deploy }))} />
        </SettingField>
      </section>
      <ResetSection section="notice" name="Site notice" onDone={reload} />
    </SettingsFrame>
  );
}
