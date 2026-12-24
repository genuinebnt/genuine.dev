"use client";

import { areaProps } from "@/lib/fieldKinds";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import MaintenancePanel from "../../../../components/admin/settings/MaintenancePanel";
import ResetSection from "../../../../components/admin/settings/ResetSection";
import { useSettingsForm } from "../../../../components/admin/settings/useSettingsForm";
import { Switch } from "../../../../components/admin/settings/controls";
import Segmented from "../../../../components/ui/Segmented";
import { DateTimeField } from "../../../../components/ui/DateTimeField";
import { countChanges, countPartChanges, isChanged, rebaseParts } from "../../../../lib/admin/settingsDraft";
import { DEFAULT_MAINTENANCE, fetchMaintenance, saveMaintenance, type Maintenance } from "../../../../lib/maintenance";
import { DEFAULT_SITE_NOTICE, NOTICE_LIMIT, endToField, fetchSiteNotice, fieldToEnd, saveSiteNotice, type NoticeTone, type SiteNotice } from "../../../../lib/siteNotice";

const TONES: { value: NoticeTone; label: string }[] = [
  { value: "info", label: "Info" },
  { value: "warning", label: "Warning" },
];

type Draft = { notice: SiteNotice; maintenance: Maintenance };
const DEFAULTS: Draft = { notice: DEFAULT_SITE_NOTICE, maintenance: DEFAULT_MAINTENANCE };

/** Settings → Site notice (docs/redesign board 27, M214): what readers are told, from a bar over the pages to a page in their place. */
export default function SiteNoticeSettingsPage() {
  const { saved, draft: page, setDraft, reload } = useSettingsForm({
    initial: DEFAULTS,
    load: () => Promise.all([fetchSiteNotice(), fetchMaintenance()]).then(([notice, maintenance]) => ({ notice, maintenance })),
    save: async (typed) => {
      if (countChanges(saved.notice, typed.notice) > 0) await saveSiteNotice(typed.notice);
      if (countChanges(saved.maintenance, typed.maintenance) > 0) await saveMaintenance(typed.maintenance);
    },
    count: countPartChanges,
    rebase: rebaseParts,
  });
  const draft = page.notice;
  const set = (change: Partial<SiteNotice>) => setDraft((current) => ({ ...current, notice: { ...current.notice, ...change } }));
  const field = (key: keyof SiteNotice) => ({ changed: isChanged(saved.notice, draft, key), onReset: () => set({ [key]: saved.notice[key] }) });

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
          {...field("enabled")}
        >
          <Switch on={draft.enabled} label="Show a notice" onChange={(enabled) => set({ enabled })} />
        </SettingField>
        <SettingField
          id="notice-message"
          label="What it says"
          help={`${draft.message.length} of ${NOTICE_LIMIT} characters. Plain text.`}
          wide
          {...field("message")}
        >
          <textarea
            {...areaProps("text")}
            className="k-inp set-area"
            rows={2}
            maxLength={NOTICE_LIMIT}
            aria-label="What the notice says"
            placeholder="Moving servers tonight. Reading still works."
            value={draft.message}
            onChange={(event) => set({ message: event.target.value })}
          />
        </SettingField>
        <SettingField
          id="notice-ends"
          label="Hide it after"
          help="It goes away by itself at this moment, in your time zone. Leave it empty to keep it until you switch it off."
          {...field("ends_at")}
        >
          <span className="set-inline">
            <DateTimeField ariaLabel="Hide the notice after" value={endToField(draft.ends_at)} onChange={(value) => set({ ends_at: fieldToEnd(value) })} />
            {draft.ends_at !== null && (
              <button type="button" className="k-btn" onClick={() => set({ ends_at: null })}>
                No end
              </button>
            )}
          </span>
        </SettingField>
        <SettingField id="notice-tone" label="Tone" help="Warning is tinted with the warning colour, for something readers should not miss." {...field("tone")}>
          <Segmented value={draft.tone} options={TONES} label="Tone" onChange={(tone) => set({ tone })} />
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
          {...field("read_only_during_deploy")}
        >
          <Switch on={draft.read_only_during_deploy} label="Read-only while a deploy runs" onChange={(read_only_during_deploy) => set({ read_only_during_deploy })} />
        </SettingField>
      </section>
      <MaintenancePanel saved={saved.maintenance} draft={page.maintenance} onChange={(change) => setDraft((current) => ({ ...current, maintenance: { ...current.maintenance, ...change } }))} />
      <ResetSection section="notice" name="Site notice" onDone={reload} />
    </SettingsFrame>
  );
}
