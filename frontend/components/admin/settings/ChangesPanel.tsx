"use client";

import { useState, type CSSProperties } from "react";
import { adminPutAiFeatures, type AiFeaturesView } from "../../../lib/admin/client";
import {
  MAX_JOURNAL_KEEP_DAYS,
  MAX_SETTING_CHANGES_PER_DAY,
  MIN_JOURNAL_KEEP_DAYS,
  parseWholeIn,
} from "../../../lib/admin/aiSettings";
import { Switch } from "./controls";

/**
 * What the assistant's changes are held to (board: Agent, "Settings · AI · Changes the assistant makes"): how long Undo
 * lasts, how many setting changes a day, and whether a preference change waits for the Allow card.
 */
export function ChangesPanel({
  features,
  onChange,
}: {
  features: AiFeaturesView;
  onChange: (next: AiFeaturesView) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [days, setDays] = useState(String(features.journal_keep_days));
  const [daily, setDaily] = useState(String(features.setting_changes_per_day));
  const keep = parseWholeIn(days, MIN_JOURNAL_KEEP_DAYS, MAX_JOURNAL_KEEP_DAYS);
  const perDay = parseWholeIn(daily, 1, MAX_SETTING_CHANGES_PER_DAY);

  async function save(next: AiFeaturesView) {
    onChange(next);
    setError(null);
    try {
      await adminPutAiFeatures(next);
    } catch {
      setError("not saved");
    }
  }

  function commitDays() {
    if (keep !== null && keep !== features.journal_keep_days) void save({ ...features, journal_keep_days: keep });
  }
  function commitDaily() {
    if (perDay !== null && perDay !== features.setting_changes_per_day) void save({ ...features, setting_changes_per_day: perDay });
  }

  return (
    <section className="ly-pn set-pn" aria-label="Changes the assistant makes">
      <h5 className="ly-pnh">
        <span>Changes the assistant makes</span>
        {error && <span className="k-pill c" style={{ "--c": "var(--bad)" } as CSSProperties}>{error}</span>}
      </h5>
      <div className="k-g2">
        <div className="k-fld">
          <label htmlFor="journal-days">Keep Undo for (days)</label>
          <input
            id="journal-days"
            className={`k-inp mono${keep === null ? " err" : ""}`}
            inputMode="numeric"
            value={days}
            onChange={(e) => setDays(e.target.value)}
            onBlur={commitDays}
            onKeyDown={(e) => e.key === "Enter" && commitDays()}
          />
          <span className={`k-help${keep === null ? " err" : ""}`}>
            {keep === null
              ? `Enter a whole number from ${MIN_JOURNAL_KEEP_DAYS} to ${MAX_JOURNAL_KEEP_DAYS}.`
              : "Older changes can no longer be taken back; the line stays as a summary."}
          </span>
        </div>
        <div className="k-fld">
          <label htmlFor="setting-daily">Setting changes per day</label>
          <input
            id="setting-daily"
            className={`k-inp mono${perDay === null ? " err" : ""}`}
            inputMode="numeric"
            value={daily}
            onChange={(e) => setDaily(e.target.value)}
            onBlur={commitDaily}
            onKeyDown={(e) => e.key === "Enter" && commitDaily()}
          />
          <span className={`k-help${perDay === null ? " err" : ""}`}>
            {perDay === null
              ? `Enter a whole number from 1 to ${MAX_SETTING_CHANGES_PER_DAY}.`
              : "The assistant stops here and says so. Taking a change back never counts."}
          </span>
        </div>
      </div>
      <div className="set-row">
        <div>
          <b>Turn on and tell me</b>
          <small>
            Apply theme, fonts, layout, navigation, profile, topics, writing goal and dictionary changes without the Allow card, and list
            them with Undo. A run that has read a comment or guestbook note still asks. Pages, posts and anything that publishes always ask.
          </small>
        </div>
        <Switch
          on={features.settings_without_card}
          label="Turn on and tell me"
          onChange={(on) => void save({ ...features, settings_without_card: on })}
        />
      </div>
    </section>
  );
}
