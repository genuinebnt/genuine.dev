"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { Select } from "@/components/ui/Select";
import { useMemo, useState } from "react";
import { failureReason } from "../../../lib/admin/client";
import { adminWorkflowSwitches, browserZone, quietWords, zoneOptions, type WorkflowSwitches } from "../../../lib/admin/workflows";
import { Switch } from "./controls";
import SettingField from "./SettingField";
import ErrorNote from "../../ui/ErrorNote";

const QUIET_FIRST = { from: "22:00", to: "07:00" };

/** The three switches for every workflow together (board 28b): pause everything, quiet hours, and the share of the cap. */
export default function WorkflowSwitchesPanel({ saved, onSaved }: { saved: WorkflowSwitches; onSaved: (switches: WorkflowSwitches) => void }) {
  const [draft, setDraft] = useState<WorkflowSwitches>(saved);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const changed = JSON.stringify(draft) !== JSON.stringify(saved);
  const zones = useMemo(() => zoneOptions(draft.quiet?.zone ?? browserZone()), [draft.quiet?.zone]);

  async function save(next: WorkflowSwitches) {
    setSaving(true);
    setError(null);
    try {
      onSaved(await adminWorkflowSwitches(next));
    } catch (err) {
      setError(failureReason(err, "Not saved."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="ly-pn set-pn" aria-label="All workflows">
      <h5 className="ly-pnh">
        <span>All workflows</span>
      </h5>
      <SettingField
        id="wf-paused"
        label="Pause everything"
        help="Nothing starts by itself while this is on, and what comes due is dropped, not saved up. Run once now still works."
      >
        <Switch
          on={draft.paused}
          label="Pause all workflows"
          disabled={saving}
          onChange={(paused) => {
            setDraft({ ...draft, paused });
            void save({ ...draft, paused });
          }}
        >
          {draft.paused ? "On" : "Off"}
        </Switch>
      </SettingField>
      <SettingField id="wf-quiet" label="Quiet hours" help="What comes due in these hours waits for them to end. A run you start yourself is never held.">
        <Switch
          on={draft.quiet !== null}
          label="Quiet hours"
          disabled={saving}
          onChange={(on) => {
            const next = { ...draft, quiet: on ? { ...QUIET_FIRST, zone: browserZone() } : null };
            setDraft(next);
            void save(next);
          }}
        >
          {quietWords(draft.quiet)}
        </Switch>
      </SettingField>
      {draft.quiet && (
        <SettingField id="wf-quiet-times" label="From, to and zone">
          <span className="set-inline">
            <input
              {...fieldProps("code")}
              className="k-inp wf-num"
              aria-label="Quiet hours begin"
              value={draft.quiet.from}
              maxLength={5}
              onChange={(event) => setDraft({ ...draft, quiet: draft.quiet && { ...draft.quiet, from: event.target.value } })}
            />
            <input
              {...fieldProps("code")}
              className="k-inp wf-num"
              aria-label="Quiet hours end"
              value={draft.quiet.to}
              maxLength={5}
              onChange={(event) => setDraft({ ...draft, quiet: draft.quiet && { ...draft.quiet, to: event.target.value } })}
            />
            <Select
              ariaLabel="Quiet hours time zone"
              value={draft.quiet.zone}
              options={zones}
              searchable
              onChange={(zone) => setDraft({ ...draft, quiet: draft.quiet && { ...draft.quiet, zone } })}
            />
          </span>
        </SettingField>
      )}
      <SettingField
        id="wf-share"
        label="Share of the monthly cap"
        labelFor="wf-share-input"
        help="Runs that start by themselves may use this much of the cap in Settings → AI; past it they are skipped until next month."
      >
        <span className="set-inline">
          <input
            {...fieldProps("decimal")}
            id="wf-share-input"
            className="k-inp wf-num"
            value={String(draft.background_share_percent)}
            onChange={(event) => setDraft({ ...draft, background_share_percent: Math.round(Number.parseFloat(event.target.value) || 0) })}
          />
          <span>%</span>
        </span>
      </SettingField>
      {error && (
        <ErrorNote>
          {error}
        </ErrorNote>
      )}
      {changed && (
        <div className="wf-actions">
          <button type="button" className="k-btn pri" disabled={saving} onClick={() => void save(draft)}>
            Save switches
          </button>
          <button type="button" className="k-btn" onClick={() => setDraft(saved)}>
            Cancel
          </button>
        </div>
      )}
    </section>
  );
}
