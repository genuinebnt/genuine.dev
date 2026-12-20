"use client";

import { useState } from "react";
import { disabledStyleRules, setStyleRule, STYLE_RULES } from "../../../lib/editor/styleSettings";
import { Switch } from "./controls";

/**
 * Which writing-style rules underline the draft (board: Editor assistant, "Settings · AI · Writing style").
 * The rules run in the browser, so the choice is kept in this browser, like the grammar popover's ignore list.
 */
export function StylePanel() {
  const [off, setOff] = useState(() => disabledStyleRules());

  return (
    <section className="ly-pn set-pn" aria-label="Writing style">
      <h5 className="ly-pnh">
        <span>Writing style</span>
      </h5>
      <div>
        {STYLE_RULES.map((rule) => (
          <div key={rule.kind} className="set-row">
            <div>
              <b>{rule.label}</b>
              <small>{rule.hint}</small>
            </div>
            <Switch
              on={!off.has(rule.kind)}
              label={rule.label}
              onChange={(on) => {
                setStyleRule(rule.kind, on);
                setOff(disabledStyleRules());
              }}
            />
          </div>
        ))}
      </div>
      <span className="k-help">The ignore list and the dictionary are the same ones the grammar check uses. Only a flagged sentence you ask to rewrite ever goes to the model.</span>
    </section>
  );
}
