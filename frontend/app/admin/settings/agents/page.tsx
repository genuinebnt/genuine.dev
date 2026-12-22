"use client";

import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import { AgentSpecsPanel } from "../../../../components/admin/settings/AgentSpecsPanel";

/** Settings → Agent specs: the spec editor of board A11 (plan §36). */
export default function AgentSpecsSettingsPage() {
  return (
    <SettingsFrame section="agents">
      <AgentSpecsPanel />
    </SettingsFrame>
  );
}
