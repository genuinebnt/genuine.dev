import { API } from "../api";
import { getToken } from "../auth/session";
import { AgentRefused } from "./client";

/** `GET /api/admin/agent/setup` (backend `infra/agent/first_run.rs`): the facts behind the first steps. */
export type Setup = {
  availability: "ready" | "no-key" | "switched-off" | "cap-reached";
  cap_cents: number;
  spent_cents: number;
  posts: number;
  style_sheet_bytes: number;
  proposed: number;
  approved: number;
  sample_draft: boolean;
  settings_without_card: boolean;
  routines_on: number;
};

export async function loadSetup(signal?: AbortSignal): Promise<Setup> {
  const res = await fetch(`${API}/api/admin/agent/setup`, { headers: { authorization: `Bearer ${getToken() ?? ""}` }, cache: "no-store", signal });
  if (!res.ok) throw new AgentRefused(res.status, "The setup steps couldn’t be loaded.");
  return (await res.json()) as Setup;
}

/** Posts the voice reading needs before it claims anything; the server holds the same number. */
export const POSTS_NEEDED = 3;

export type StepState = "done" | "todo" | "blocked";

export type Step = {
  id: "switch-on" | "voice" | "memories" | "try" | "defaults";
  title: string;
  state: StepState;
  line: string;
  /** Where the one action for this step lives; absent when there is nothing to do. */
  action?: { label: string; href: string };
};

/** The practice draft (backend `seed_demo::ASSISTANT_SAMPLE_SLUG`). */
export const SAMPLE_SLUG = "try-the-assistant-here";

const dollars = (cents: number) => `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;

/**
 * The first steps in order (board Agent.dc.html "First run", docs/AGENT-PLAN.md §48), each read from what exists. Only the
 * steps that are built appear: the sample-draft sandbox and the defaults picker are not.
 */
export function setupSteps(setup: Setup, triedSample = false): Step[] {
  const money = `cap ${dollars(setup.cap_cents)}, ${dollars(setup.spent_cents)} spent this month`;
  const switchOn: Step =
    setup.availability === "ready"
      ? { id: "switch-on", title: "Switch on", state: "done", line: `On · ${money}.` }
      : {
          id: "switch-on",
          title: "Switch on",
          state: "todo",
          line:
            setup.availability === "no-key"
              ? "No model key yet. Nothing is sent anywhere until you add one and turn the assistant on."
              : setup.availability === "switched-off"
                ? "Added but switched off. What is sent: your draft text, the selection and retrieved posts. Never subscribers, emails or keys."
                : `This month’s cap is reached (${money}). Raise it or wait for next month.`,
          action: { label: "Open Settings → AI", href: "/admin/settings/ai" },
        };

  const hasSheet = setup.style_sheet_bytes > 0;
  const voice: Step = hasSheet
    ? { id: "voice", title: "Your voice", state: "done", line: "A style sheet is written; the assistant always has it in front of it.", action: { label: "Edit it", href: "/admin/assistant/memory" } }
    : setup.posts < POSTS_NEEDED
      ? { id: "voice", title: "Your voice", state: "blocked", line: `Needs ${POSTS_NEEDED} published posts of your own to read; you have ${setup.posts}.` }
      : {
          id: "voice",
          title: "Your voice",
          state: "todo",
          line: `Reads your ${setup.posts} published posts on this server. No model needed. A style sheet is proposed; you edit it.`,
          action: { label: "Read my posts", href: "/admin/assistant/memory" },
        };

  const memories: Step =
    setup.proposed > 0
      ? { id: "memories", title: "Memories", state: "todo", line: `${setup.proposed} proposed. Approve or reject each.`, action: { label: `Review ${setup.proposed}`, href: "/admin/assistant/memory" } }
      : setup.approved > 0
        ? { id: "memories", title: "Memories", state: "done", line: `${setup.approved} in force.` }
        : setup.posts === 0
          ? { id: "memories", title: "Memories", state: "blocked", line: "No memories yet. Publish a post, or add one with /remember." }
          : {
              id: "memories",
              title: "Memories",
              state: "todo",
              line: "No memories yet. It can propose habits of your writing, each with a quote from a post, for you to approve.",
              action: { label: "Learn from my posts", href: "/admin/assistant/memory" },
            };

  // The server cannot see whether the owner has tried the sample, so the browser remembers that they opened it.
  const tryIt: Step = setup.sample_draft
    ? {
        id: "try",
        title: "Try it safely",
        state: triedSample ? "done" : "todo",
        line: "On a sample draft, not a real post: ask for a rewrite, accept it, then undo it. You see the whole loop before it touches your writing.",
        action: { label: "Open the sample", href: `/admin/edit/${SAMPLE_SLUG}` },
      }
    : {
        id: "try",
        title: "Try it safely",
        state: "blocked",
        line: "The practice draft is part of the sample content. Show the sample in Settings → Sample content to get it.",
        action: { label: "Open sample content", href: "/admin/settings/sample-content" },
      };

  // Nothing here is a choice to make: it says what the assistant does by default and where the owner has moved it.
  const moved = setup.settings_without_card || setup.routines_on > 0;
  const defaults: Step = {
    id: "defaults",
    title: "Defaults",
    state: "done",
    line: moved
      ? `${setup.settings_without_card ? "Settings changes are made without an Allow card. " : ""}${setup.routines_on > 0 ? `${setup.routines_on} ${setup.routines_on === 1 ? "routine runs" : "routines run"} on a schedule or event. ` : ""}Everything else asks first.`
      : "Every change asks for your Allow first, and no routine runs until you schedule it.",
    action: moved ? { label: "Review in Settings → AI", href: "/admin/settings/ai" } : undefined,
  };
  return [switchOn, voice, memories, tryIt, defaults];
}

/** The card goes away once nothing is left to do: a step that cannot be done yet (blocked) does not keep it open. */
export const allDone = (steps: Step[]): boolean => steps.every((step) => step.state !== "todo");
