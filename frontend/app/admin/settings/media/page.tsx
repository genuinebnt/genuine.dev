"use client";

import { useCallback, useEffect, useState } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import ResetSection from "../../../../components/admin/settings/ResetSection";
import { useSettingsDraft } from "../../../../components/admin/settings/draft";
import { Segmented, Switch } from "../../../../components/admin/settings/controls";
import { countChanges, isChanged } from "../../../../lib/admin/settingsDraft";
import { failureReason } from "../../../../lib/admin/client";
import {
  DEFAULT_MEDIA_SETTINGS,
  fetchMediaSettings,
  saveMediaSettings,
  type MaxWidth,
  type MediaSettings,
  type Quality,
} from "../../../../lib/mediaSettings";

const QUALITY: { value: Quality; label: string }[] = [
  { value: "compact", label: "Compact" },
  { value: "balanced", label: "Balanced" },
  { value: "sharp", label: "Sharp" },
];
const WIDTH: { value: MaxWidth; label: string }[] = [
  { value: "1600", label: "1600" },
  { value: "2400", label: "2400" },
  { value: "3200", label: "3200" },
  { value: "original", label: "As uploaded" },
];

/** Settings → Media (docs/redesign board 27, M212). */
export default function MediaSettingsPage() {
  const [saved, setSaved] = useState<MediaSettings>(DEFAULT_MEDIA_SETTINGS);
  const [draft, setDraft] = useState<MediaSettings>(DEFAULT_MEDIA_SETTINGS);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    void fetchMediaSettings().then((value) => {
      setSaved(value);
      setDraft(value);
    });
  }, []);
  useEffect(reload, [reload]);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await saveMediaSettings(draft);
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

  const reset = <K extends keyof MediaSettings>(key: K) => setDraft((current) => ({ ...current, [key]: saved[key] }));

  return (
    <SettingsFrame section="media">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>New uploads</span>
        </h5>
        <SettingField
          id="media-width"
          label="Widest original kept"
          help="A wider image is scaled down when it arrives, which saves disk. Images already uploaded are not touched. Smaller copies for phones are made either way."
          changed={isChanged(saved, draft, "max_width")}
          onReset={() => reset("max_width")}
        >
          <Segmented value={draft.max_width} options={WIDTH} label="Widest original kept" onChange={(max_width) => setDraft((c) => ({ ...c, max_width }))} />
        </SettingField>
        <SettingField
          id="media-quality"
          label="Quality of the smaller copies"
          help="The WebP and AVIF copies phones and narrow columns load. Compact is lightest, Sharp is clearest."
          changed={isChanged(saved, draft, "quality")}
          onReset={() => reset("quality")}
        >
          <Segmented value={draft.quality} options={QUALITY} label="Quality of the smaller copies" onChange={(quality) => setDraft((c) => ({ ...c, quality }))} />
        </SettingField>
        <SettingField
          id="media-strip"
          label="Remove location data from photos"
          help="A JPEG is stored without its camera data, GPS position included. It is saved again at high quality, so it is not byte for byte what you uploaded."
          changed={isChanged(saved, draft, "strip_location")}
          onReset={() => reset("strip_location")}
        >
          <Switch on={draft.strip_location} label="Remove location data from photos" onChange={(strip_location) => setDraft((c) => ({ ...c, strip_location }))} />
        </SettingField>
      </section>
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Before you publish</span>
        </h5>
        <SettingField
          id="media-alt"
          label="Alt text is required"
          help="An image with no alt text becomes an error in the editor's checks instead of a warning."
          changed={isChanged(saved, draft, "alt_required")}
          onReset={() => reset("alt_required")}
        >
          <Switch on={draft.alt_required} label="Alt text is required" onChange={(alt_required) => setDraft((c) => ({ ...c, alt_required }))} />
        </SettingField>
      </section>
      <ResetSection section="media" name="Media" onDone={reload} />
    </SettingsFrame>
  );
}
