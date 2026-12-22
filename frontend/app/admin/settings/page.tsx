"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SettingsIndex } from "../../../components/admin/settings/SettingsIndex";
import { loadRailFacts, NO_FACTS } from "../../../lib/admin/settingsFacts";
import { SETTINGS_SECTIONS } from "../../../lib/admin/settingsSections";
import { PHONE_QUERY } from "../../../lib/phone";

/**
 * Settings on a phone opens on the list of its sections and what each is set to. A wider screen has that list beside every section,
 * so there it goes straight to the first one.
 */
export default function SettingsIndexPage() {
  const router = useRouter();
  const [facts, setFacts] = useState(NO_FACTS);

  useEffect(() => {
    if (window.matchMedia(PHONE_QUERY).matches) void loadRailFacts().then(setFacts);
    else router.replace(`/admin/settings/${SETTINGS_SECTIONS[0].id}`);
  }, [router]);

  return (
    <div className="ly-page set-home">
      <div className="ly-head">
        <h1 className="ly-h1">Settings</h1>
      </div>
      <SettingsIndex facts={facts} />
    </div>
  );
}
