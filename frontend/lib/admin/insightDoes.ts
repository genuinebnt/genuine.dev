import { formatTime } from "../dates";
import { holdBackground } from "./aiUsage";
import { adminGetAiFeatures, adminPutAiFeatures } from "./client";
import type { AgentInsight } from "./insights";

/** Does what a card's button says, and resolves with what was done and the way back. */
export type InsightDoes = () => Promise<{ said: string; undo: () => Promise<unknown> }>;

async function holdBackgroundWork() {
  const { until } = await holdBackground(true);
  return {
    said: until ? `Background work waits until ${formatTime(until, { local: true })}.` : "Background work waits.",
    undo: () => holdBackground(false),
  };
}

/** Read again just before it is written: another tab may have changed a switch since. */
async function setGlossaryWeekly(weekly: boolean) {
  await adminPutAiFeatures({ ...(await adminGetAiFeatures()), glossary_weekly: weekly });
}

async function readGlossaryOnMondays() {
  await setGlossaryWeekly(true);
  return { said: "Glossary drafts now run on Mondays.", undo: () => setGlossaryWeekly(false) };
}

/** The cards whose button changes one thing that can be taken back. Their link leads to where the same thing is switched by hand. */
const DOES: Record<string, InsightDoes> = {
  ai_day_runs_out: holdBackgroundWork,
  ai_idle_job: readGlossaryOnMondays,
};

/** What this card's button does in place, or `null` when it is a link. A card with nothing left to hold links to the figures. */
export const insightDoes = (insight: Pick<AgentInsight, "detector" | "action">): InsightDoes | null =>
  insight.action?.href.endsWith("#jobs") ? (DOES[insight.detector] ?? null) : null;
