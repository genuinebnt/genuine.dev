"use client";

import { useCallback, useEffect, useState } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import { Switch } from "../../../../components/admin/settings/controls";
import { failureReason } from "../../../../lib/admin/client";
import { actedText, adminInsightPrefs, detectorLabel, setInsightPref, type DetectorPref } from "../../../../lib/admin/insights";
import { showToast } from "../../../../lib/toast";

/**
 * Settings → Insights (docs/redesign `Refresh38` G): one switch per check, saved at once, with how often its cards were
 * acted on over 30 days. A check acted on under a tenth of the time gets the offer to switch it off.
 */
export default function InsightsSettingsPage() {
  const [checks, setChecks] = useState<DetectorPref[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());

  const load = useCallback(() => {
    adminInsightPrefs().then(setChecks, () => setError("Couldn't load the checks."));
  }, []);
  useEffect(load, [load]);

  async function toggle(check: DetectorPref, enabled: boolean) {
    setChecks((rows) => rows && rows.map((row) => (row.id === check.id ? { ...row, enabled } : row)));
    try {
      await setInsightPref(check.id, enabled);
    } catch (err) {
      setChecks((rows) => rows && rows.map((row) => (row.id === check.id ? { ...row, enabled: !enabled } : row)));
      showToast({ text: failureReason(err, "Not saved. The switch is back where it was.") });
    }
  }

  const on = checks?.filter((check) => check.enabled).length ?? 0;
  return (
    <SettingsFrame section="insights">
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Checks</span>
          <span className="wri-cap">{checks ? `${checks.length} checks · ${on} on` : error ?? "Loading"}</span>
        </h5>
        {checks?.map((check) => (
          <SettingField
            key={check.id}
            id={`insight-${check.id}`}
            label={detectorLabel(check.id)}
            help={
              <>
                {check.describes}
                {check.suggest_off && check.enabled && !kept.has(check.id) && (
                  <span className="set-offer" role="group" aria-label={`${detectorLabel(check.id)} is rarely acted on`}>
                    {actedText(check)}{check.dismissed > 0 ? `, ${check.dismissed} dismissed` : ""} in 30 days. Switch it off?{" "}
                    <button type="button" className="set-btn" onClick={() => void toggle(check, false)}>
                      Switch off
                    </button>
                    <button type="button" className="set-btn" onClick={() => setKept((now) => new Set(now).add(check.id))}>
                      Keep
                    </button>
                  </span>
                )}
              </>
            }
          >
            <span className="set-inline">
              <span className="set-rate">{actedText(check)}</span>
              <Switch on={check.enabled} label={`${detectorLabel(check.id)} on`} onChange={(enabled) => void toggle(check, enabled)} />
            </span>
          </SettingField>
        ))}
        <p className="set-note">
          Switching a check off resolves its cards at the next run. The assistant&apos;s wording follows Settings → AI; the sentence under each card never needs it.
        </p>
      </section>
    </SettingsFrame>
  );
}
