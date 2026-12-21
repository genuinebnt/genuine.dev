"use client";

import { useState } from "react";
import { disabledStyleRules, setStyleRule, STYLE_RULES } from "../../../lib/editor/styleSettings";
import { readVoiceSample, sampleIsUsable, setVoiceDrift, voiceDriftOn } from "../../../lib/editor/voice";
import SettingField from "./SettingField";
import { Switch } from "./controls";

/**
 * Which writing-style rules underline the draft (board: Editor assistant, "Settings · AI · Writing style").
 * The rules run in the browser, so the choice is kept in this browser, like the grammar popover's ignore list.
 */
export function StylePanel() {
  const [off, setOff] = useState(() => disabledStyleRules());
  const [drift, setDrift] = useState(() => voiceDriftOn());
  // The page remounts this panel when the voice sample below is measured, so the switch enables once the sample is big enough.
  const usable = sampleIsUsable(readVoiceSample());

  return (
    <section className="ly-pn set-pn" aria-label="Writing style">
      <h5 className="ly-pnh">
        <span>Writing style</span>
      </h5>
      {STYLE_RULES.map((rule) => (
        <SettingField key={rule.kind} id={`style-${rule.kind}`} label={rule.label} help={rule.hint}>
          <Switch
            on={!off.has(rule.kind)}
            label={rule.label}
            onChange={(on) => {
              setStyleRule(rule.kind, on);
              setOff(disabledStyleRules());
            }}
          />
        </SettingField>
      ))}
      <SettingField id="style-voice-drift" label="Drift from my voice" help={usable ? "Flags a paragraph whose sentences or reading grade are far outside your own usual." : "Needs the voice sample: measure three or more of your posts below."}>
        <Switch
          on={drift && usable}
          label="Drift from my voice"
          disabled={!usable}
          onChange={(on) => {
            setVoiceDrift(on);
            setDrift(voiceDriftOn());
          }}
        />
      </SettingField>
      <span className="k-help">The ignore list and the dictionary are the same ones the grammar check uses. Only a flagged sentence you ask to rewrite ever goes to the model.</span>
    </section>
  );
}
