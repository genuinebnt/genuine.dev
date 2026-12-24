"use client";

import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import ResetSection from "../../../../components/admin/settings/ResetSection";
import { useSettingsForm } from "../../../../components/admin/settings/useSettingsForm";
import { Switch } from "../../../../components/admin/settings/controls";
import Segmented from "../../../../components/ui/Segmented";
import { DEFAULT_MEDIA_SETTINGS, fetchMediaSettings, saveMediaSettings, type MaxWidth, type Quality } from "../../../../lib/mediaSettings";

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
  const { draft, set, field, reload } = useSettingsForm({ initial: DEFAULT_MEDIA_SETTINGS, load: fetchMediaSettings, save: saveMediaSettings });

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
          {...field("max_width")}
        >
          <Segmented value={draft.max_width} options={WIDTH} label="Widest original kept" onChange={(max_width) => set("max_width", max_width)} />
        </SettingField>
        <SettingField
          id="media-quality"
          label="Quality of the smaller copies"
          help="The WebP and AVIF copies phones and narrow columns load. Compact is lightest, Sharp is clearest."
          {...field("quality")}
        >
          <Segmented value={draft.quality} options={QUALITY} label="Quality of the smaller copies" onChange={(quality) => set("quality", quality)} />
        </SettingField>
        <SettingField
          id="media-strip"
          label="Remove location data from photos"
          help="A JPEG is stored without its camera data, GPS position included. It is saved again at high quality, so it is not byte for byte what you uploaded."
          {...field("strip_location")}
        >
          <Switch on={draft.strip_location} label="Remove location data from photos" onChange={(strip_location) => set("strip_location", strip_location)} />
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
          {...field("alt_required")}
        >
          <Switch on={draft.alt_required} label="Alt text is required" onChange={(alt_required) => set("alt_required", alt_required)} />
        </SettingField>
      </section>
      <ResetSection section="media" name="Media" onDone={reload} />
    </SettingsFrame>
  );
}
