"use client";

import Link from "next/link";
import { say, type NextStep, type Problem, type Tone } from "../../../lib/agent/messages";
import { settingsFor } from "../../../lib/ai/gate";

/** What a screen can do about a message; a button for a step it cannot do is left off. */
export type Steps = Partial<Record<NextStep, () => void>>;

/** Steps that are only a way somewhere, the same from every screen. */
const LINKS: Partial<Record<NextStep, string>> = {
  ai_settings: "/admin/settings/ai",
  ai_key: settingsFor("no-key"),
  ai_switch: settingsFor("switched-off"),
  raise_cap: settingsFor("cap-reached"),
  sign_in: "/admin/login",
};

const LOOK: Record<Tone, { mod: string; mark: string }> = {
  ok: { mod: "", mark: "✓" },
  info: { mod: " i", mark: "↻" },
  warn: { mod: " w", mark: "!" },
  error: { mod: " e", mark: "×" },
};

/**
 * One message of the catalogue as the board draws it (section "Undo, resume, retry, messages"): what happened, what it means
 * for the owner's work, the next step, and the cause code under Details. `banner` is the same card across the whole panel.
 */
export default function Notice({ problem, steps = {}, banner = false }: { problem: Problem; steps?: Steps; banner?: boolean }) {
  const entry = say(problem);
  const look = LOOK[entry.tone];
  const buttons = [entry.next, entry.also].flatMap((button) => (button && (LINKS[button.step] || steps[button.step]) ? [button] : []));
  return (
    <div className={`ag-ts${look.mod}${banner ? " banner" : ""}`} role={entry.tone === "error" ? "alert" : "status"}>
      <i aria-hidden="true">{look.mark}</i>
      <span>
        <b>{entry.what}</b>
        {entry.means}
      </span>
      {buttons.length > 0 && (
        <span className="a">
          {buttons.map((button, index) => {
            const style = `k-btn xs ${index === 0 ? "go" : "ghost"}`;
            const href = LINKS[button.step];
            return href ? (
              <Link key={button.step} className={style} href={href}>
                {button.label}
              </Link>
            ) : (
              <button key={button.step} type="button" className={style} onClick={steps[button.step]}>
                {button.label}
              </button>
            );
          })}
        </span>
      )}
      <details>
        <summary>Details</summary>
        <code>
          {entry.cause}
          {problem.detail ? ` · ${problem.detail}` : ""}
        </code>
      </details>
    </div>
  );
}
