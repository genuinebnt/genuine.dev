"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import ResetSection from "../../../../components/admin/settings/ResetSection";
import { useSettingsDraft } from "../../../../components/admin/settings/draft";
import { Segmented } from "../../../../components/admin/settings/controls";
import { Select } from "../../../../components/ui/Select";
import { countChanges, isChanged } from "../../../../lib/admin/settingsDraft";
import { failureReason } from "../../../../lib/admin/client";
import { fetchTimeSettings } from "../../../../lib/siteTheme";
import { DEFAULT_TIME_SETTINGS, knownTimeZones, saveTimeSettings, type Clock, type DateStyle, type TimeSettings, type WeekStart } from "../../../../lib/timeSettings";
import { formatDateTime, formatDay, setTimeSettings, weekOrder, weekdayName } from "../../../../lib/dates";

const STYLE: { value: DateStyle; label: string }[] = [
  { value: "day_month", label: "20 Dec 2026" },
  { value: "iso", label: "2026-12-20" },
];
const WEEK: { value: WeekStart; label: string }[] = [
  { value: "monday", label: "Monday" },
  { value: "sunday", label: "Sunday" },
  { value: "saturday", label: "Saturday" },
];
const CLOCK: { value: Clock; label: string }[] = [
  { value: "24h", label: "24-hour" },
  { value: "12h", label: "12-hour" },
];

/** Settings → Time and dates (docs/redesign board 27, M209). */
export default function TimeSettingsPage() {
  const [saved, setSaved] = useState<TimeSettings>(DEFAULT_TIME_SETTINGS);
  const [draft, setDraft] = useState<TimeSettings>(DEFAULT_TIME_SETTINGS);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [browserZone, setBrowserZone] = useState("");

  const reload = useCallback(() => {
    void fetchTimeSettings().then((value) => {
      setTimeSettings(value);
      setSaved(value);
      setDraft(value);
    });
  }, []);
  useEffect(reload, [reload]);
  useEffect(() => setBrowserZone(Intl.DateTimeFormat().resolvedOptions().timeZone), []);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await saveTimeSettings(draft);
      setTimeSettings(draft);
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

  const reset = <K extends keyof TimeSettings>(key: K) => setDraft((current) => ({ ...current, [key]: saved[key] }));

  const zones = useMemo(
    () => [{ value: "", label: browserZone ? `Each screen's own (this browser: ${browserZone})` : "Each screen's own" }, ...knownTimeZones().map((zone) => ({ value: zone, label: zone }))],
    [browserZone],
  );

  // The preview is the real formatter run on the draft, so what is shown is what a save does.
  const instant = new Date(Date.UTC(2026, 11, 20, 21, 5));
  const preview = {
    day: formatDay(instant, { weekday: "short", year: "always", local: true, settings: draft }),
    stamp: formatDateTime(instant, { year: "always", local: true, settings: draft }),
    week: weekOrder(draft).map((weekday) => weekdayName(weekday)).join(" "),
  };

  return (
    <SettingsFrame section="time">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Where and how</span>
        </h5>
        <SettingField
          id="time-zone"
          label="Time zone"
          help="Times on the site and on your own screens are shown in this zone. Left empty, public pages use UTC and your screens use this browser's zone. The Calendar still groups days by this browser's zone."
          changed={isChanged(saved, draft, "time_zone")}
          onReset={() => reset("time_zone")}
        >
          <Select ariaLabel="Time zone" value={draft.time_zone} options={zones} onChange={(time_zone) => setDraft((c) => ({ ...c, time_zone }))} searchable />
        </SettingField>
        <SettingField
          id="time-style"
          label="How a day is written"
          help="A date with the month spelled out reads the same in every language. 2026-12-20 sorts and never gets mixed up between day and month."
          changed={isChanged(saved, draft, "date_style")}
          onReset={() => reset("date_style")}
        >
          <Segmented value={draft.date_style} options={STYLE} label="How a day is written" onChange={(date_style) => setDraft((c) => ({ ...c, date_style }))} />
        </SettingField>
        <SettingField
          id="time-clock"
          label="Clock"
          help="How a time of day is written: 14:05 or 2:05 PM."
          changed={isChanged(saved, draft, "clock")}
          onReset={() => reset("clock")}
        >
          <Segmented value={draft.clock} options={CLOCK} label="Clock" onChange={(clock) => setDraft((c) => ({ ...c, clock }))} />
        </SettingField>
        <SettingField
          id="time-week"
          label="First day of the week"
          help="The calendar, the publishing week and date pickers start on this day. Statistics heatmaps stay Monday first."
          changed={isChanged(saved, draft, "week_start")}
          onReset={() => reset("week_start")}
        >
          <Segmented value={draft.week_start} options={WEEK} label="First day of the week" onChange={(week_start) => setDraft((c) => ({ ...c, week_start }))} />
        </SettingField>
      </section>
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Preview</span>
        </h5>
        <SettingField id="time-pv-day" label="A day">
          <span className="mono">{preview.day}</span>
        </SettingField>
        <SettingField id="time-pv-moment" label="A moment">
          <span className="mono">{preview.stamp}</span>
        </SettingField>
        <SettingField id="time-pv-week" label="A week">
          <span className="mono">{preview.week}</span>
        </SettingField>
      </section>
      <ResetSection section="time" name="Time and dates" onDone={reload} />
    </SettingsFrame>
  );
}
