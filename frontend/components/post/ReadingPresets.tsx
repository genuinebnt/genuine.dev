"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useState } from "react";
import {
  MAX_NAME_LENGTH,
  MAX_PRESETS,
  presetMatches,
  readPresets,
  withoutPreset,
  withPreset,
  writePresets,
  type ReadingPreset,
} from "../../lib/readingPresets";
import { writeReadingPrefs, type ReadingPrefs } from "../../lib/siteExtras";
import CloseIcon from "../ui/CloseIcon";

/**
 * Reading presets (board 29, M296): the Aa combinations the reader saved by name, one tap to switch.
 * "+ Save current" asks for a name in place; the preset in use is marked and can be removed.
 */
export function ReadingPresets({ prefs }: { prefs: ReadingPrefs }) {
  const [presets, setPresets] = useState<ReadingPreset[]>([]);
  const [naming, setNaming] = useState(false);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    const load = () => setPresets(readPresets());
    load();
    window.addEventListener("reading-presets-updated", load);
    return () => window.removeEventListener("reading-presets-updated", load);
  }, []);

  const save = () => {
    writePresets(withPreset(presets, draft, prefs));
    setNaming(false);
    setDraft("");
  };

  return (
    <div className="rdl-row rdl-presets">
      <span className="k-lab">Presets</span>
      <div className="rdl-chips" role="group" aria-label="Reading presets">
        {presets.map((preset) => {
          const on = presetMatches(prefs, preset);
          return (
            <span key={preset.name} className={`rdl-chip${on ? " on" : ""}`}>
              <button type="button" aria-pressed={on} onClick={() => writeReadingPrefs(preset.values)}>
                {preset.name}
              </button>
              {on && (
                <button type="button" className="x" aria-label={`Remove preset ${preset.name}`} onClick={() => writePresets(withoutPreset(presets, preset.name))}>
                  <CloseIcon size={14} />
                </button>
              )}
            </span>
          );
        })}
        {naming ? (
          <input {...fieldProps("text")}
            className="rdl-chip-in"
            aria-label="Preset name"
            value={draft}
            maxLength={MAX_NAME_LENGTH}
            placeholder="Name it"
            autoFocus
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => (draft.trim() ? save() : setNaming(false))}
            onKeyDown={(e) => {
              if (e.key === "Enter") save();
              if (e.key === "Escape") {
                e.stopPropagation();
                setNaming(false);
                setDraft("");
              }
            }}
          />
        ) : (
          presets.length < MAX_PRESETS && (
            <button type="button" className="rdl-chip add" onClick={() => setNaming(true)}>
              + Save current
            </button>
          )
        )}
      </div>
    </div>
  );
}
