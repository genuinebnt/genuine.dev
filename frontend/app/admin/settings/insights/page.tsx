"use client";

import { useCallback, useEffect, useState } from "react";
import SettingsFrame from "../../../../components/admin/settings/SettingsFrame";
import SettingField from "../../../../components/admin/settings/SettingField";
import { Switch } from "../../../../components/admin/settings/controls";
import { failureReason } from "../../../../lib/admin/client";
import { actedText, adminInsightPrefs, detectorGroups, detectorLabel, setInsightPref, type DetectorPref } from "../../../../lib/admin/insights";
import Disclosure from "../../../../components/ui/Disclosure";
import { usePhone } from "../../../../lib/phone";
import { showToast } from "../../../../lib/toast";
import LoadError from "../../../../components/admin/LoadError";

/**
 * Settings → Insights (docs/redesign `Refresh38` G): one switch per check, saved at once, with how often its cards were
 * acted on over 30 days. A check acted on under a tenth of the time gets the offer to switch it off. On a phone the checks are in
 * closed groups by what they watch.
 */
export default function InsightsSettingsPage() {
  const [checks, setChecks] = useState<DetectorPref[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());

  const phone = usePhone();

  const load = useCallback(() => {
    adminInsightPrefs().then(
      (next) => {
        setChecks(next);
        setError(null);
      },
      (err) => setError(failureReason(err, "Try again in a moment.")),
    );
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
  const groups = detectorGroups(checks ?? []);
  const offered = (check: DetectorPref) => check.suggest_off && check.enabled && !kept.has(check.id);
  const row = (check: DetectorPref) => (
    <SettingField
      key={check.id}
      id={`insight-${check.id}`}
      label={detectorLabel(check.id)}
      help={
        <>
          {check.describes}
          {offered(check) && (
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
      <span className="set-rate">{actedText(check)}</span>
      <Switch on={check.enabled} label={`${detectorLabel(check.id)} on`} onChange={(enabled) => void toggle(check, enabled)} />
    </SettingField>
  );
  return (
    <SettingsFrame section="insights" waiting={!checks && !error}>
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Checks</span>
          <span className="wri-cap">{checks ? `${checks.length} checks · ${on} on` : ""}</span>
        </h5>
        {!checks && error && <LoadError title="The checks could not be loaded" reason={error} onRetry={load} />}
        {phone ? (
          <div>
            {groups.map((group) => {
              const rare = group.checks.filter(offered).length;
              return (
                <Disclosure key={group.title} title={group.title} note={`${group.checks.filter((check) => check.enabled).length} on${rare > 0 ? ` · ${rare} rarely used` : ""}`}>
                  {group.checks.map(row)}
                </Disclosure>
              );
            })}
          </div>
        ) : (
          checks?.map(row)
        )}
        <p className="set-note">
          Switching a check off resolves its cards at the next run. The assistant&apos;s wording follows Settings → AI; the sentence under each card never needs it.
        </p>
      </section>
    </SettingsFrame>
  );
}
