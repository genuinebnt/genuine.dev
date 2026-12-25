import { ownerFetch } from "../auth/session";
import { refusal } from "./client";

/** Why an answer was good or not. */
export type Reason = "wrong" | "too_long" | "too_short" | "too_complicated" | "wanted_drawing" | "no_drawing" | "clear_words" | "good_example" | "liked_drawing";

/** What the owner thought of an answer; `note` is what they said was wrong. */
export type Rating = { good: boolean; reason: Reason | null; note: string };

type Choice = { reason: Reason; label: string };

/** The reasons under each thumb. The server says them by the same words (`Reason::label` in `answer_ratings.rs`). */
export const REASONS: { good: Choice[]; off: Choice[] } = {
  good: [
    { reason: "clear_words", label: "Clear words" },
    { reason: "good_example", label: "Good example" },
    { reason: "liked_drawing", label: "Liked the drawing" },
  ],
  off: [
    { reason: "wrong", label: "This was wrong" },
    { reason: "too_long", label: "Too long" },
    { reason: "too_short", label: "Too short" },
    { reason: "too_complicated", label: "Too complicated" },
    { reason: "wanted_drawing", label: "Wanted a drawing" },
    { reason: "no_drawing", label: "No drawing needed" },
  ],
};

/** How the rule behind a reason stands: it can be made one, the reason keeps coming back so it is asked about, or it is one already. */
export type RuleStanding = { state: "offered" } | { state: "asked"; text: string; reasons: string[]; answers: number } | { state: "in_use"; text: string };

/** A rule that was made or turned down. `undo` goes back to the server as it came. */
export type DecidedRule = { text: string; /** The words of the opposite rule, which it took the place of. */ replaced: string | null; undo: unknown[] };

const headers = { "content-type": "application/json" };

async function ask(path: string, method: string, body?: unknown): Promise<Response> {
  const res = await ownerFetch(`/api/admin/agent/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!res.ok) throw await refusal(res);
  return res;
}

/** Keeps what the owner thought of the answer of `run`, or takes it back with null. Says how the rule behind the reason stands. */
export async function rateAnswer(run: string, rating: Rating | null): Promise<RuleStanding | null> {
  if (!rating) {
    await ask(`runs/${run}/rating`, "DELETE");
    return null;
  }
  const res = await ask(`runs/${run}/rating`, "PUT", rating);
  return ((await res.json()) as { rule: RuleStanding | null }).rule;
}

/** Makes the rule behind `reason` hold in new answers, or turns it down for good. */
export async function decideRule(reason: Reason, decision: "keep" | "refuse"): Promise<DecidedRule> {
  return (await (await ask("answer-rules", "POST", { reason, decision })).json()) as DecidedRule;
}

export async function undoRule({ undo }: DecidedRule): Promise<void> {
  await ask("answer-rules/undo", "POST", undo);
}

/** "You said “Too long” about 3 answers this month. Make this a rule for new chats?" */
export const habitWords = ({ reasons, answers }: Extract<RuleStanding, { state: "asked" }>): string =>
  `You said ${reasons.map((reason) => `“${reason}”`).join(" or ")} about ${answers} answers this month. Make this a rule for new chats?`;
