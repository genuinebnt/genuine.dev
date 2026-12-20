"use client";

import { useCallback, useEffect, useState } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import ResetSection from "../../../../components/admin/settings/ResetSection";
import { useSettingsDraft } from "../../../../components/admin/settings/draft";
import { Segmented, Switch } from "../../../../components/admin/settings/controls";
import { countChanges, isChanged } from "../../../../lib/admin/settingsDraft";
import type { CodeChoice } from "../../../../lib/siteExtras";
import { fetchSiteReading, saveSiteReading } from "../../../../lib/siteTheme";
import {
  DEFAULT_SITE_READING,
  applySiteMotion,
  type FootnoteChoice,
  type LineSpacingChoice,
  type MotionLevel,
  type Moments,
  type SiteReading,
  type TextSize,
} from "../../../../lib/siteReading";

const TEXT_SIZES: { value: TextSize; label: string }[] = [
  { value: "small", label: "S" },
  { value: "default", label: "M" },
  { value: "large", label: "L" },
];
const LINE_SPACINGS: { value: LineSpacingChoice; label: string }[] = [
  { value: "compact", label: "Compact" },
  { value: "default", label: "Default" },
  { value: "relaxed", label: "Relaxed" },
];
const FOOTNOTES: { value: FootnoteChoice; label: string }[] = [
  { value: "side", label: "Beside" },
  { value: "hover", label: "On hover" },
  { value: "end", label: "At the end" },
];
const CODE_CHOICES: { value: CodeChoice; label: string }[] = [
  { value: "auto", label: "By device" },
  { value: "on", label: "On" },
  { value: "off", label: "Off" },
];
const MOTION: { value: MotionLevel; label: string }[] = [
  { value: "full", label: "Full" },
  { value: "calm", label: "Calm" },
  { value: "off", label: "Off" },
];
const MOMENTS: { key: keyof Moments; label: string; help: string }[] = [
  { key: "finish", label: "Finished-reading moment", help: "The ring and check at the end of an article. Off shows the finished state without playing it." },
  { key: "covers", label: "Cover loops", help: "Cover art that animates. Off leaves the first frame." },
];

/** Settings → Reading and motion (docs/redesign board 27, M205 and M206). */
export default function ReadingSettingsPage() {
  const [saved, setSaved] = useState<SiteReading>(DEFAULT_SITE_READING);
  const [reading, setReading] = useState<SiteReading>(DEFAULT_SITE_READING);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    void fetchSiteReading().then((value) => {
      setSaved(value);
      setReading(value);
      applySiteMotion(value);
    });
  }, []);
  useEffect(reload, [reload]);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await saveSiteReading(reading);
      applySiteMotion(reading);
      setSaved(reading);
    } catch {
      setError("not saved");
    } finally {
      setSaving(false);
    }
  }

  useSettingsDraft({
    changes: countChanges(flat(saved), flat(reading)),
    saving,
    error,
    onSave: save,
    onDiscard: () => setReading(saved),
  });

  const set = <K extends keyof SiteReading>(key: K, value: SiteReading[K]) => setReading((current) => ({ ...current, [key]: value }));
  const field = <K extends keyof SiteReading>(key: K) => ({
    changed: isChanged(saved, reading, key),
    onReset: () => set(key, saved[key]),
  });
  const momentField = (key: keyof Moments) => ({
    changed: saved.moments[key] !== reading.moments[key],
    onReset: () => set("moments", { ...reading.moments, [key]: saved.moments[key] }),
  });

  return (
    <SettingsFrame section="reading">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Reading defaults</span>
        </h5>
        <SettingField id="text-size" label="Text size" help="New readers start here. A reader who picks their own size in Aa keeps it." {...field("text_size")}>
          <Segmented label="Text size" value={reading.text_size} options={TEXT_SIZES} onChange={(value) => set("text_size", value)} />
        </SettingField>
        <SettingField id="line-spacing" label="Line spacing" help="The gap between lines of body text." {...field("line_spacing")}>
          <Segmented label="Line spacing" value={reading.line_spacing} options={LINE_SPACINGS} onChange={(value) => set("line_spacing", value)} />
        </SettingField>
        <SettingField id="footnotes" label="Footnotes" help="Where a footnote shows: beside its reference, on hover, or listed at the end." {...field("footnotes")}>
          <Segmented label="Footnotes" value={reading.footnotes} options={FOOTNOTES} onChange={(value) => set("footnotes", value)} />
        </SettingField>
        <SettingField id="code-wrap" label="Wrap code lines" help="By device wraps on phones and scrolls sideways elsewhere." {...field("code_wrap")}>
          <Segmented label="Wrap code lines" value={reading.code_wrap} options={CODE_CHOICES} onChange={(value) => set("code_wrap", value)} />
        </SettingField>
        <SettingField id="code-lines" label="Code line numbers" help="By device hides them on phones and shows them elsewhere." {...field("code_lines")}>
          <Segmented label="Code line numbers" value={reading.code_lines} options={CODE_CHOICES} onChange={(value) => set("code_lines", value)} />
        </SettingField>
      </section>
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Motion</span>
        </h5>
        <SettingField
          id="motion"
          label="Site motion"
          help="Calm keeps every motion at half the duration. Off stops it for everyone, as a reader's reduce-motion switch does."
          {...field("motion")}
        >
          <Segmented label="Site motion" value={reading.motion} options={MOTION} onChange={(value) => set("motion", value)} />
        </SettingField>
        {MOMENTS.map((moment) => (
          <SettingField key={moment.key} id={`moment-${moment.key}`} label={moment.label} help={moment.help} {...momentField(moment.key)}>
            <Switch on={reading.moments[moment.key]} label={moment.label} onChange={(on) => set("moments", { ...reading.moments, [moment.key]: on })} />
          </SettingField>
        ))}
      </section>
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Keyboard</span>
        </h5>
        <SettingField
          id="reader-shortcuts"
          label="Single-key shortcuts for readers"
          help="Keys like / and g then h. Turn them off if readers who type into the page trip over them. You keep them when signed in."
          {...field("reader_shortcuts")}
        >
          <Switch on={reading.reader_shortcuts} label="Single-key shortcuts for readers" onChange={(on) => set("reader_shortcuts", on)} />
        </SettingField>
      </section>
      <ResetSection section="reading" name="Reading and motion" onDone={reload} />
    </SettingsFrame>
  );
}

/** The moments sit one level down; the change count and the changed dots read them side by side with the rest. */
const flat = ({ moments, ...rest }: SiteReading) => ({ ...rest, ...Object.fromEntries(Object.entries(moments).map(([name, on]) => [`moment_${name}`, on])) });
