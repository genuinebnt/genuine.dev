"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { allDone, loadSetup, setupSteps, type Setup } from "../../../lib/agent/setup";
import { showUndoToast } from "../../../lib/toast";
import LineIcon from "../../ui/LineIcon";

const HIDDEN_KEY = "assistant-setup-hidden";
const TRIED_KEY = "assistant-setup-sample-opened";

/**
 * "Set up the assistant" on the empty chat (board Agent.dc.html "First run", docs/AGENT-PLAN.md §48): the first steps, each
 * read from what exists, so a step done elsewhere shows as done here. Skippable, and gone once every step is done. Nothing
 * here spends money: each step links to the screen where the one action lives.
 */
export default function SetupCard() {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [tried, setTried] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    setHidden(window.localStorage.getItem(HIDDEN_KEY) === "1");
    setTried(window.localStorage.getItem(TRIED_KEY) === "1");
    const controller = new AbortController();
    // The card is a nicety: if the counts cannot be read it stays out of the way rather than showing a wrong step.
    loadSetup(controller.signal).then(
      setSetup,
      () => undefined,
    );
    return () => controller.abort();
  }, []);

  const steps = setup ? setupSteps(setup, tried) : null;
  if (hidden || !steps || allDone(steps)) return null;
  const done = steps.filter((step) => step.state === "done").length;
  return (
    <section className="ag-set" aria-label="Set up the assistant">
      <header>
        <div>
          <b>Set up the assistant</b>
          <span>
            {done} of {steps.length} done · skippable, nothing is spent without a yes
          </span>
        </div>
        <button
          type="button"
          className="k-btn"
          onClick={() => {
            window.localStorage.setItem(HIDDEN_KEY, "1");
            setHidden(true);
            showUndoToast("Closed", () => {
              window.localStorage.removeItem(HIDDEN_KEY);
              setHidden(false);
            });
          }}
        >
          Skip for now
        </button>
      </header>
      <ol>
        {steps.map((step, index) => (
          <li key={step.id} data-state={step.state}>
            <i aria-hidden>{step.state === "done" ? <LineIcon name="check" size={12} /> : index + 1}</i>
            <div>
              <b>{step.title}</b>
              <span>{step.line}</span>
            </div>
            {step.action && (
              <Link
                className="k-btn"
                href={step.action.href}
                onClick={() => {
                  if (step.id === "try") window.localStorage.setItem(TRIED_KEY, "1");
                }}
              >
                {step.action.label}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
