"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useState, type CSSProperties } from "react";
import { adminPutAiFeatures, type AiFeaturesView } from "../../../lib/admin/client";
import {
  MAX_JOURNAL_KEEP_DAYS,
  MAX_SETTING_CHANGES_PER_DAY,
  MIN_JOURNAL_KEEP_DAYS,
  parseWholeIn,
} from "../../../lib/admin/aiSettings";
import { preferenceChanges } from "../../../lib/agent/journal";
import { plural } from "../../../lib/plural";
import { Switch } from "./controls";
import SettingField from "./SettingField";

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
  const [lately, setLately] = useState<string | null>(null);
  useEffect(() => {
    preferenceChanges().then(
      ({ days: window, changes }) => setLately(`In the last ${window} days it made ${plural(changes, "change")} of this kind.`),
      // The switch works without the count, so nothing is said when it can't be read.
      () => {},
    );
  }, []);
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
      <SettingField
        id="journal-days"
        label="Keep Undo for (days)"
        labelFor="journal-days-input"
        help={keep === null ? undefined : "Older changes can no longer be taken back; the line stays as a summary."}
        error={keep === null ? `Enter a whole number from ${MIN_JOURNAL_KEEP_DAYS} to ${MAX_JOURNAL_KEEP_DAYS}.` : null}
      >
        <input {...fieldProps("number")}
          id="journal-days-input"
          className={`k-inp mono num${keep === null ? " err" : ""}`}
          value={days}
          onChange={(e) => setDays(e.target.value)}
          onBlur={commitDays}
          onKeyDown={(e) => e.key === "Enter" && commitDays()}
        />
      </SettingField>
      <SettingField
        id="setting-daily"
        label="Preference changes per day"
        labelFor="setting-daily-input"
        help={perDay === null ? undefined : "Settings, dictionary words, saved views, scheduled times and notification states. The assistant stops here and says so. Taking a change back never counts."}
        error={perDay === null ? `Enter a whole number from 1 to ${MAX_SETTING_CHANGES_PER_DAY}.` : null}
      >
        <input {...fieldProps("number")}
          id="setting-daily-input"
          className={`k-inp mono num${perDay === null ? " err" : ""}`}
          value={daily}
          onChange={(e) => setDaily(e.target.value)}
          onBlur={commitDaily}
          onKeyDown={(e) => e.key === "Enter" && commitDaily()}
        />
      </SettingField>
      <SettingField
        id="settings-without-card"
        label="Turn on and tell me"
        help={`Apply theme, fonts, layout, navigation, profile, topics, writing goal and dictionary changes without the Allow card, and list them with Undo. A run that has read a comment or guestbook note still asks. Pages, posts and anything that publishes always ask.${lately ? ` ${lately}` : ""}`}
      >
        <Switch
          on={features.settings_without_card}
          label="Turn on and tell me"
          onChange={(on) => void save({ ...features, settings_without_card: on })}
        />
      </SettingField>
    </section>
  );
}
