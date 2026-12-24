"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { Checkbox } from "@/components/ui/Checkbox";
import { Select } from "@/components/ui/Select";
import { useMemo } from "react";
import {
  SCHEDULE_PRESETS,
  TRIGGER_KINDS,
  eventWords,
  newTrigger,
  triggerWords,
  whenWords,
  zoneOptions,
  type WorkflowList,
  type WorkflowTrigger,
} from "../../../lib/admin/workflows";
import Segmented from "../../ui/Segmented";
import SettingField from "./SettingField";
import { PredicateEditor } from "./WorkflowSteps";

/** The "Starts" fields of the workflow editor: which of the seven triggers, and what each one needs. */
export default function WorkflowTrigger({
  trigger,
  onChange,
  list,
  self,
  next,
}: {
  trigger: WorkflowTrigger;
  onChange: (trigger: WorkflowTrigger) => void;
  list: WorkflowList;
  /** The workflow's own name, so a chain cannot follow itself. */
  self: string;
  /** Where a schedule would fire next, from the server's preview. */
  next: string[];
}) {
  const zones = useMemo(() => zoneOptions(trigger.kind === "schedule" ? trigger.zone : "UTC"), [trigger]);
  return (
    <>
      <SettingField id="wf-trigger" label="Starts" help="Run once now is always there, whatever you pick.">
        <Segmented
          value={trigger.kind}
          options={TRIGGER_KINDS}
          label="What starts it"
          onChange={(kind) => kind !== trigger.kind && onChange(newTrigger(kind, list, self))}
        />
      </SettingField>
      {trigger.kind === "schedule" && (
        <>
          <SettingField id="wf-rule" label="Rule" labelFor="wf-rule-input" help="Minute, hour, day of month, month, day of week. For example 0 8 * * mon is Mondays at 08:00.">
            <span className="wf-rule">
              <input
                {...fieldProps("code")}
                id="wf-rule-input"
                className="k-inp mono"
                value={trigger.rule}
                onChange={(event) => onChange({ ...trigger, rule: event.target.value })}
              />
              <span className="k-chips">
                {SCHEDULE_PRESETS.map((preset) => (
                  <button key={preset.rule} type="button" className="k-chip sm" onClick={() => onChange({ ...trigger, rule: preset.rule })}>
                    {preset.label}
                  </button>
                ))}
              </span>
            </span>
          </SettingField>
          <SettingField id="wf-zone" label="Time zone" help="The rule means this zone's clock, including when the clocks change.">
            <Select ariaLabel="Time zone" value={trigger.zone} options={zones} onChange={(zone) => onChange({ ...trigger, zone })} searchable />
          </SettingField>
          <SettingField id="wf-next" label="Next five">
            <ol className="wf-next">{next.length === 0 ? <li>None: check the rule.</li> : next.map((at) => <li key={at}>{whenWords(at, trigger.zone)}</li>)}</ol>
          </SettingField>
        </>
      )}
      {trigger.kind === "event" && (
        <SettingField id="wf-events" label="When" help="Each time one of these happens, the workflow runs once.">
          <span className="wf-events">
            {list.events.map((kind) => (
              <Checkbox
                key={kind}
                checked={trigger.events.includes(kind)}
                onChange={(on) => onChange({ ...trigger, events: on ? [...trigger.events, kind] : trigger.events.filter((e) => e !== kind) })}
              >
                {eventWords(kind)}
              </Checkbox>
            ))}
          </span>
        </SettingField>
      )}
      {trigger.kind === "idle" && (
        <SettingField
          id="wf-idle"
          label="Quiet for"
          labelFor="wf-idle-input"
          help="Days a draft goes untouched. Each quiet spell starts one run; a draft that was already quiet when you turn this on is left alone."
        >
          <input
            {...fieldProps("decimal")}
            id="wf-idle-input"
            className="k-inp wf-num"
            value={String(trigger.days)}
            onChange={(event) => onChange({ kind: "idle", days: Math.max(0, Math.round(Number.parseFloat(event.target.value) || 0)) })}
          />
        </SettingField>
      )}
      {trigger.kind === "state" && <StateFields trigger={trigger} onChange={onChange} list={list} />}
      {trigger.kind === "chained" && (
        <SettingField id="wf-chain" label="Starts after" help="At most two workflows follow each other; a loop is refused when you save.">
          <Select
            ariaLabel="The workflow this one follows"
            value={trigger.after}
            placeholder="Another workflow"
            options={list.workflows.filter((item) => item.name !== self).map((item) => ({ value: item.name, label: item.name, detail: triggerWords(item.workflow.trigger) }))}
            onChange={(after) => onChange({ kind: "chained", after })}
          />
        </SettingField>
      )}
      {trigger.kind === "inbound" && (
        <p className="wf-why">
          Your own tool starts it by calling a private address with a token. Save the workflow, then make the token on its card. What the call sends reaches the steps as <code>{"{{event}}"}</code>, as data to read, never as orders.
        </p>
      )}
    </>
  );
}

function StateFields({
  trigger,
  onChange,
  list,
}: {
  trigger: Extract<WorkflowTrigger, { kind: "state" }>;
  onChange: (trigger: WorkflowTrigger) => void;
  list: WorkflowList;
}) {
  const check = list.checks.find((candidate) => candidate.name === trigger.check);
  return (
    <>
      <SettingField id="wf-state-check" label="Look at" help="Asked about once a minute. No model, no cost.">
        <Select
          ariaLabel="What the state trigger looks at"
          value={trigger.check}
          options={list.checks.map((candidate) => ({ value: candidate.name, label: candidate.name, detail: candidate.facts.join(", ") }))}
          onChange={(picked) => {
            const found = list.checks.find((candidate) => candidate.name === picked);
            onChange({ ...trigger, check: picked, args: {}, when: { kind: "compare", fact: found?.facts[0] ?? "", op: "gt", value: 0 } });
          }}
        />
      </SettingField>
      {check && check.args.length > 0 && (
        <SettingField id="wf-state-args" label="Settings">
          <span className="wf-grid">
            {check.args.map((arg) => (
              <label key={arg.name} className="wf-lab">
                <span>{arg.name}</span>
                <input
                  {...fieldProps("decimal")}
                  className="k-inp wf-num"
                  placeholder={String(arg.default)}
                  value={trigger.args?.[arg.name] ?? ""}
                  onChange={(event) => {
                    const { [arg.name]: _dropped, ...rest } = trigger.args ?? {};
                    const value = Math.round(Number.parseFloat(event.target.value));
                    onChange({ ...trigger, args: Number.isFinite(value) ? { ...rest, [arg.name]: value } : rest });
                  }}
                />
              </label>
            ))}
          </span>
        </SettingField>
      )}
      <SettingField id="wf-state-when" label="Starts when" help="It starts when the condition comes true, not on every look while it stays true." wide>
        <PredicateEditor value={trigger.when} offered={{ facts: check?.facts ?? [], lists: [] }} onChange={(when) => onChange({ ...trigger, when })} name="the state trigger" />
      </SettingField>
    </>
  );
}
