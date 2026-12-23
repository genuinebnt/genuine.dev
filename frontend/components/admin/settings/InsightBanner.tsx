"use client";

import { bannerFor, headlineSentence, SETTINGS_BANNER_DETECTORS } from "../../../lib/admin/insights";
import { useAgentInsights } from "../../../lib/admin/useAgentInsights";
import { InsightActions, InsightFolded } from "../InsightActions";

/**
 * One line at the top of a Settings page when the engine has something to say about what the page controls
 * (AGENT-PLAN §38, board 38 M): a backup that is old, a deploy that rolled back, a disk that is nearly full.
 */
export default function InsightBanner({ section }: { section: string }) {
  // Pages with no banner do not ask the server at all.
  if (!SETTINGS_BANNER_DETECTORS[section]) return null;
  return <BannerLine section={section} />;
}

function BannerLine({ section }: { section: string }) {
  const { state, answer, pending, defer, undo } = useAgentInsights("settings");
  if (state.mode !== "agent") return null;
  const insight = bannerFor(section, state.data.insights);
  if (!insight) return null;
  const folded = pending[insight.key];
  if (folded) return <InsightFolded folded={folded} onUndo={() => undo(insight.key)} />;
  return (
    <div className={`set-insight ${insight.severity}`} role="status">
      <i aria-hidden="true" />
      <span>
        <b>{headlineSentence(insight.headline)}</b> {insight.body}
      </span>
      <InsightActions insight={insight} onAct={() => void answer(insight, "acted")} onSnooze={(days) => defer(insight, "snooze", days)} onDismiss={() => defer(insight, "dismiss")} />
    </div>
  );
}
