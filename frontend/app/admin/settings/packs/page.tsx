"use client";

import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import PacksPanel from "../../../../components/admin/settings/PacksPanel";

/** Settings → Packs and agents: what the assistant is built from (plan §36). */
export default function PacksSettingsPage() {
  return (
    <SettingsFrame section="packs">
      <PacksPanel />
    </SettingsFrame>
  );
}
