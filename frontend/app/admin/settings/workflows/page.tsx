"use client";

import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import WorkflowsPanel from "../../../../components/admin/settings/WorkflowsPanel";

/** Settings → Workflows: saved routines that run on a schedule or when something happens (plan §45). */
export default function WorkflowsSettingsPage() {
  return (
    <SettingsFrame section="workflows">
      <WorkflowsPanel />
    </SettingsFrame>
  );
}
