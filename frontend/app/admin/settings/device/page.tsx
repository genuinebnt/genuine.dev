"use client";

import { useEffect, useState } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import { Switch } from "../../../../components/admin/settings/controls";
import Segmented from "../../../../components/ui/Segmented";
import { DEFAULT_COMFORT, readComfortPrefs, writeComfortPrefs, type ComfortPrefs, type Density } from "../../../../lib/comfort";
import { HOME_DEVICES, cardsFor, showsCard, useAdminHome, writeAdminHome, type HomeDevice } from "../../../../lib/adminHome";

const DENSITY: { value: Density; label: string }[] = [
  { value: "comfortable", label: "Comfortable" },
  { value: "compact", label: "Compact" },
];
const DEVICE_LABEL: Record<HomeDevice, string> = { phone: "Phone", desktop: "Desktop" };
const DEVICE_OPTIONS = HOME_DEVICES.map((value) => ({ value, label: DEVICE_LABEL[value] }));

/**
 * Settings → On this device (docs/redesign board 29, M291 and M295). Nothing here is saved on the server: row height and the
 * admin home's cards belong to this browser, so a phone and a desktop each keep their own. Choices apply at once.
 */
export default function DeviceSettingsPage() {
  const [comfort, setComfort] = useState<ComfortPrefs>(DEFAULT_COMFORT);
  const [device, setDevice] = useState<HomeDevice>("desktop");
  const home = useAdminHome();
  useEffect(() => {
    setComfort(readComfortPrefs());
    setDevice(window.matchMedia("(max-width: 900px)").matches ? "phone" : "desktop");
  }, []);

  function chooseDensity(change: Partial<ComfortPrefs>) {
    writeComfortPrefs(change);
    setComfort((current) => ({ ...current, ...change }));
  }

  return (
    <SettingsFrame section="device">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>List rows</span>
        </h5>
        <SettingField id="admin-density" label="In the admin pages" help="The Library and its collections. Compact fits more rows and leaves out the line under a title.">
          <Segmented label="Admin list rows" value={comfort.adminDensity} options={DENSITY} onChange={(adminDensity) => chooseDensity({ adminDensity })} />
        </SettingField>
        <SettingField id="reader-density" label="On the reading pages" help="Articles, series, wiki and Library rows as a reader sees them. Readers choose their own in Aa.">
          <Segmented label="Reading list rows" value={comfort.density} options={DENSITY} onChange={(density) => chooseDensity({ density })} />
        </SettingField>
      </section>
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Admin home</span>
        </h5>
        <SettingField id="home-device" label="Cards on" help="A phone and a desktop keep their own cards. The phone layout is the one used on screens up to 900px wide.">
          <Segmented label="Device" value={device} options={DEVICE_OPTIONS} onChange={setDevice} />
        </SettingField>
        {cardsFor(device).map((card) => (
          <SettingField key={`${device}-${card.key}`} id={`home-${device}-${card.key}`} label={card.label} help={card.help}>
            <Switch on={showsCard(home, device, card.key)} label={`${card.label} on the ${device}`} onChange={(on) => writeAdminHome(device, card.key, on)} />
          </SettingField>
        ))}
      </section>
    </SettingsFrame>
  );
}
