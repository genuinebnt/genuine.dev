import type { AiFeature } from "../admin/client";
import type { Reads } from "../agent/files";

/** Whether an AI feature can run right now; mirrors `domain::AiAvailability`. "checking" is the moment before the server answers. */
export type AiState = "checking" | "unreachable" | "ready" | "no-key" | "switched-off" | "cap-reached";

export interface AiAvailability {
  model: string;
  monthly_cap_cents: number;
  spent_cents: number;
  selection_only: boolean;
  /** Whether a figure or a code block is sent with its section all the same. */
  section_with_block?: boolean;
  /** What the model behind the editor's tools reads besides text. */
  reads?: Reads;
  /** What the model of the assistant's chat reads besides text. */
  assistant_reads: Reads;
  /** The model that writes down the owner's speech; null when no model that is set up listens. */
  listener: string | null;
  features: { feature: AiFeature; state: Exclude<AiState, "checking" | "unreachable"> }[];
}

/** The state of one feature. `answered` is whether the server has replied yet: an answer that is `null` means it could not be asked, and nothing then offers a call that may not work. */
export function stateOf(availability: AiAvailability | null, answered: boolean, feature: AiFeature): AiState {
  if (!availability) return answered ? "unreachable" : "checking";
  return availability.features.find((entry) => entry.feature === feature)?.state ?? "switched-off";
}

/** Why a control is disabled, in words that say what to do; null when there is nothing to explain. */
export function reasonFor(state: AiState): string | null {
  switch (state) {
    case "no-key":
      return "No AI provider is set up. Add a key in Settings → AI.";
    case "switched-off":
      return "This is switched off in Settings → AI.";
    case "cap-reached":
      return "This month's AI budget is used up. It comes back next month, or raise the cap in Settings → AI.";
    case "unreachable":
      return "Couldn't check the AI settings. Reload to try again.";
    default:
      return null;
  }
}

/** Where in Settings → AI what stands in the way is changed: the key, the switches or the cap. */
export function settingsFor(state: AiState): string {
  switch (state) {
    case "no-key":
      return "/admin/settings/ai#set-ai-key";
    case "switched-off":
      return "/admin/settings/ai?tab=helps";
    case "cap-reached":
      return "/admin/settings/ai#set-ai-cap";
    default:
      return "/admin/settings/ai";
  }
}

/** `reasonFor` in half a line, where a link to Settings → AI stands beside it. */
export function shortReason(state: AiState, what: string): string {
  switch (state) {
    case "no-key":
      return `${what} needs a key`;
    case "cap-reached":
      return "This month’s AI budget is used up";
    case "unreachable":
      return "Couldn’t check the AI settings";
    default:
      return `${what} is switched off`;
  }
}

const dollars = (cents: number) => `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;

/** "$1.20 of $10 used this month", the cost hint shown next to every Ask AI control. */
export function budgetHint(availability: AiAvailability | null): string | null {
  if (!availability) return null;
  return `${dollars(availability.spent_cents)} of ${dollars(availability.monthly_cap_cents)} used this month`;
}
