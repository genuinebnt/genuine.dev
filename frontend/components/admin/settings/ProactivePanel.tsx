"use client";

import { useState } from "react";
import { neverSuggested, proactiveEnabled, resetNeverSuggested, setProactiveEnabled } from "../../../lib/editor/proactiveChip";
import SettingField from "./SettingField";
import { Switch } from "./controls";

/**
 * The proactive chip's switch and its "never suggest" list (board: Editor assistant, "Settings · AI · While you select").
 * Both live in this browser, next to the style rules, because the chip is drawn by the browser too.
 */
export function ProactivePanel() {
  const [on, setOn] = useState(() => proactiveEnabled());
  const [never, setNever] = useState(() => [...neverSuggested()]);

  return (
    <section className="ly-pn set-pn" aria-label="While you select">
      <h5 className="ly-pnh">
        <span>While you select</span>
      </h5>
      <SettingField
        id="proactive-chip"
        label="Suggest an action after a pause on a selection"
        help="Off by default. One quiet chip at most, only after you stop for two seconds on a few words; it never opens a panel and never calls the assistant until you click it."
      >
        <Switch
          on={on}
          label="Suggest an action after a pause on a selection"
          onChange={(next) => {
            setProactiveEnabled(next);
            setOn(proactiveEnabled());
          }}
        />
      </SettingField>
      <SettingField id="proactive-never" label="Never suggested" help={never.length ? undefined : "Nothing yet. “Never suggest this” on the chip adds an action here."}>
        {never.length > 0 && (
          <span className="set-never">
            {never.join(" · ")}
            <button
              type="button"
              className="k-btn xs"
              onClick={() => {
                resetNeverSuggested();
                setNever([...neverSuggested()]);
              }}
            >
              Reset
            </button>
          </span>
        )}
      </SettingField>
    </section>
  );
}
