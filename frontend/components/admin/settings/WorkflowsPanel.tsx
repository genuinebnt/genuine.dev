"use client";

import { areaProps, fieldProps } from "@/lib/fieldKinds";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { Checkbox } from "@/components/ui/Checkbox";
import { Select } from "@/components/ui/Select";
import { useCallback, useEffect, useMemo, useState } from "react";
import { failureReason } from "../../../lib/admin/client";
import { openAssistant } from "../../../lib/agent/dock";
import {
  MISSED_OPTIONS,
  OVERLAP_OPTIONS,
  SCHEDULE_PRESETS,
  adminDeleteWorkflow,
  adminDryRunWorkflow,
  adminPreviewWorkflow,
  adminRunWorkflow,
  adminSaveWorkflow,
  adminSwitchWorkflow,
  adminWorkflows,
  aboutWords,
  blankWorkflow,
  costWords,
  dollarsToMicros,
  eventWords,
  isEditable,
  microsToDollars,
  nameFrom,
  nextStepId,
  slotWords,
  startFrom,
  stepSummary,
  triggerWords,
  type DryRun,
  type Estimate,
  type Workflow,
  type WorkflowItem,
  type WorkflowList,
  type WorkflowSlot,
  type WorkflowStep,
  type WorkflowTrigger,
} from "../../../lib/admin/workflows";
import { Segmented, Switch } from "./controls";
import SettingField from "./SettingField";
import { formatDateTime, getTimeSettings } from "../../../lib/dates";

const TRIGGER_KINDS: { value: WorkflowTrigger["kind"]; label: string }[] = [
  { value: "manual", label: "Manual" },
  { value: "schedule", label: "Schedule" },
  { value: "event", label: "Event" },
  { value: "idle", label: "Idle" },
];

function browserZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

function zoneOptions(current: string): { value: string; label: string }[] {
  let names: string[] = [];
  try {
    names = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.("timeZone") ?? [];
  } catch {
    names = [];
  }
  const all = new Set(["UTC", ...names, current]);
  return [...all].sort().map((name) => ({ value: name, label: name }));
}

function when(text: string, zone?: string): string {
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return text;
  // A routine's own zone is the one its rule means, so it overrides the site's choice here.
  const settings = zone ? { ...getTimeSettings(), time_zone: zone } : undefined;
  return formatDateTime(date, { weekday: "short", local: true, settings });
}

/** Settings → Workflows (docs/redesign Agent board, "Workflows · scheduling"): saved routines and when they run. */
export default function WorkflowsPanel() {
  const confirm = useConfirm();
  const [list, setList] = useState<WorkflowList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ workflow: Workflow; isNew: boolean } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    adminWorkflows().then(setList, () => setError("Couldn't load workflows."));
  }, []);
  useEffect(load, [load]);

  // A run takes a while: look again while one is going, so its row ends by itself.
  const running = list?.workflows.some((item) => item.recent.some((slot) => slot.state === "running" || slot.state === "waiting"));
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(load, 5000);
    return () => window.clearInterval(timer);
  }, [running, load]);

  async function act(name: string, work: () => Promise<unknown>, failure: string) {
    setBusy(name);
    setError(null);
    try {
      await work();
      load();
    } catch (err) {
      setError(failureReason(err, failure));
    } finally {
      setBusy(null);
    }
  }

  async function remove(item: WorkflowItem) {
    const ok = await confirm({
      title: `Delete ${item.name}?`,
      body: "Its versions and its run history go with it. Conversations it made stay in the assistant.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (ok) await act(item.name, () => adminDeleteWorkflow(item.name), "Not deleted.");
  }

  return (
    <>
      <section className="ly-pn set-pn">
        <h5 className="ly-pnh">
          <span>Saved routines</span>
          <span className="wf-head">
            {list && list.starters.length > 0 && (
              <Select
                ariaLabel="Start from a template"
                value=""
                placeholder="Start from a template"
                options={list.starters.map((starter) => ({ value: starter.key, label: starter.title, detail: triggerWords(starter.workflow.trigger) }))}
                onChange={(key) => {
                  const starter = list.starters.find((candidate) => candidate.key === key);
                  if (starter) setEditing({ workflow: startFrom(starter, browserZone(), list.workflows.map((item) => item.name)), isNew: true });
                }}
              />
            )}
            <button type="button" className="k-btn" onClick={() => setEditing({ workflow: blankWorkflow(browserZone()), isNew: true })}>
              New workflow
            </button>
          </span>
        </h5>
        <p className="wf-why">
          A workflow asks the assistant to do something on a schedule or when something happens, and tells you what it found. It only prepares: a change it proposes waits for your yes, like any other. A new workflow is off until you turn it on.
        </p>
        {error && (
          <p className="wf-error" role="alert">
            {error}
          </p>
        )}
      </section>

      {editing && list && (
        <WorkflowEditor
          key={editing.workflow.name || "new"}
          start={editing.workflow}
          isNew={editing.isNew}
          list={list}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}

      {list && list.workflows.length === 0 && !editing && (
        <section className="ly-pn set-pn">
          <p className="wf-empty">No workflows yet. Make one to have a weekly summary, or a look at each new comment, waiting when you open the site.</p>
        </section>
      )}

      {list?.workflows.map((item) => (
        <WorkflowCard
          key={item.name}
          item={item}
          busy={busy === item.name}
          onSwitch={(on) => act(item.name, () => adminSwitchWorkflow(item.name, on), on ? "Not turned on." : "Not turned off.")}
          onRun={() => act(item.name, () => adminRunWorkflow(item.name), "Not started.")}
          onEdit={() => setEditing({ workflow: item.workflow, isNew: false })}
          onDelete={() => void remove(item)}
        />
      ))}
    </>
  );
}

function WorkflowCard({
  item,
  busy,
  onSwitch,
  onRun,
  onEdit,
  onDelete,
}: {
  item: WorkflowItem;
  busy: boolean;
  onSwitch: (on: boolean) => void;
  onRun: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const trigger = item.workflow.trigger;
  const zone = trigger.kind === "schedule" ? trigger.zone : undefined;
  const [dry, setDry] = useState<DryRun | null>(null);
  const [dryError, setDryError] = useState<string | null>(null);
  const [rehearsing, setRehearsing] = useState(false);
  async function rehearse() {
    setRehearsing(true);
    setDryError(null);
    try {
      setDry(await adminDryRunWorkflow(item.workflow));
    } catch (err) {
      setDry(null);
      setDryError(failureReason(err, "The dry run did not work."));
    } finally {
      setRehearsing(false);
    }
  }
  return (
    <section className="ly-pn set-pn wf-card" aria-label={item.name}>
      <h5 className="ly-pnh">
        <span>{item.name}</span>
        <span className="wf-head">
          <span className="k-tp" style={{ "--c": item.enabled ? "var(--grn)" : "var(--dim)" } as React.CSSProperties}>
            {item.enabled ? "On" : "Off"}
          </span>
          <Switch on={item.enabled} label={`Turn ${item.name} on`} disabled={busy} onChange={onSwitch} />
        </span>
      </h5>
      <p className="wf-why">{item.workflow.description}</p>
      <dl className="wf-facts">
        <div>
          <dt>Starts</dt>
          <dd>{triggerWords(trigger)}</dd>
        </div>
        {item.next.length > 0 && (
          <div>
            <dt>Next</dt>
            <dd>{item.next.slice(0, 3).map((at) => when(at, zone)).join(" · ")}</dd>
          </div>
        )}
        <div>
          <dt>Steps</dt>
          <dd>
            {item.workflow.steps.length} · version {item.version}
          </dd>
        </div>
      </dl>
      {item.disabled_reason && (
        <p className="wf-banner" role="status">
          <b>Switched off after {item.consecutive_failures} failures.</b> {item.disabled_reason}
        </p>
      )}
      <div className="wf-actions">
        <button type="button" className="k-btn" disabled={busy} onClick={onRun}>
          Run once now
        </button>
        <button type="button" className="k-btn" disabled={rehearsing} onClick={() => void rehearse()}>
          Dry run
        </button>
        <button type="button" className="k-btn" onClick={onEdit}>
          Edit
        </button>
        <button type="button" className="k-btn" onClick={onDelete}>
          Delete
        </button>
      </div>
      {(dry || dryError) && <DryRunResult dry={dry} error={dryError} limitMicros={item.workflow.limits.cost_micros_per_month} />}
      <RunHistory slots={item.recent} />
    </section>
  );
}

/** The board's dry-run panel: what would run, with what, what it would cost. It spends and changes nothing. */
function DryRunResult({ dry, error, limitMicros }: { dry: DryRun | null; error: string | null; limitMicros?: number | null }) {
  if (error) {
    return (
      <p className="wf-error" role="alert">
        {error}
      </p>
    );
  }
  if (!dry) return null;
  return (
    <div className="wf-dry" aria-label="Dry run">
      <div className="wf-dry-h">
        <b>Dry run</b>
        <small>recorded responses · no cost · nothing changed</small>
      </div>
      {dry.steps.map((step, index) => (
        <div key={`${step.id}-${index}`} className="wf-dry-step">
          <i aria-hidden="true">✓</i>
          <span>
            <b>{step.kind}</b> · {step.summary}
          </span>
          <small>{step.kind === "agent" ? `${step.assumed ? "guess " : "est. "}${costWords(step.micros)}` : "—"}</small>
        </div>
      ))}
      {dry.fault && (
        <p className="wf-error" role="alert">
          It stopped here: {dry.fault}
        </p>
      )}
      <p className="wf-why">
        This path would cost {aboutWords(dry.expected_micros)}; the dearest path, {aboutWords(dry.worst_case_micros)}.
        {dry.assumed && " Some steps have not run yet, so their cost is a guess."}
        {dry.over_run_limit && " That is over the most one run may spend."}
        {limitMicros ? ` Cap for this workflow: ${costWords(limitMicros)} a month.` : ""}
      </p>
    </div>
  );
}

function RunHistory({ slots }: { slots: WorkflowSlot[] }) {
  if (slots.length === 0) return <p className="wf-empty">No runs yet.</p>;
  return (
    <table className="wf-runs">
      <thead>
        <tr>
          <th scope="col">When</th>
          <th scope="col">Result</th>
          <th scope="col">Cost</th>
          <th scope="col" />
        </tr>
      </thead>
      <tbody>
        {slots.map((slot) => (
          <tr key={slot.id}>
            <td>{when(slot.due_at)}</td>
            <td>
              <span className="k-tp" style={{ "--c": slotColour(slot.state) } as React.CSSProperties}>
                {slotWords(slot.state)}
              </span>
              {slot.note && <small>{slot.note}</small>}
            </td>
            <td>{costWords(slot.cost_micros)}</td>
            <td>
              {slot.thread_id && (
                <button type="button" className="k-btn xs" onClick={() => openAssistant({ thread: slot.thread_id ?? undefined })}>
                  Open
                </button>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function slotColour(state: WorkflowSlot["state"]): string {
  if (state === "done") return "var(--grn)";
  if (state === "failed") return "var(--bad)";
  if (state === "running" || state === "waiting") return "var(--vio)";
  if (state === "missed" || state === "stopped") return "var(--warn)";
  return "var(--dim)";
}

function WorkflowEditor({
  start,
  isNew,
  list,
  onClose,
  onSaved,
}: {
  start: Workflow;
  isNew: boolean;
  list: WorkflowList;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState<Workflow>(start);
  const [problems, setProblems] = useState<string[]>([]);
  const [next, setNext] = useState<string[]>([]);
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [dry, setDry] = useState<DryRun | null>(null);
  const [dryError, setDryError] = useState<string | null>(null);
  const [rehearsing, setRehearsing] = useState(false);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // What the server thinks of the definition and when a schedule would fire, looked up a moment after the last edit.
  const text = JSON.stringify(draft);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      adminPreviewWorkflow(JSON.parse(text) as Workflow).then(
        (preview) => {
          setProblems(preview.problems);
          setNext(preview.next);
          setEstimate(preview.estimate);
        },
        () => {},
      );
    }, 350);
    return () => window.clearTimeout(timer);
  }, [text]);

  const set = (patch: Partial<Workflow>) => setDraft((current) => ({ ...current, ...patch }));
  const setStep = (index: number, step: WorkflowStep) => set({ steps: draft.steps.map((s, i) => (i === index ? step : s)) });
  const move = (index: number, by: number) => {
    const steps = [...draft.steps];
    const [taken] = steps.splice(index, 1);
    steps.splice(index + by, 0, taken);
    set({ steps });
  };
  const trigger = draft.trigger;
  const zones = useMemo(() => zoneOptions(trigger.kind === "schedule" ? trigger.zone : "UTC"), [trigger]);
  const agentOptions = [{ value: "", label: "The assistant" }, ...list.agents.map((name) => ({ value: name, label: name }))];

  function pickTrigger(kind: WorkflowTrigger["kind"]) {
    if (kind === trigger.kind) return;
    if (kind === "manual") set({ trigger: { kind } });
    else if (kind === "schedule") set({ trigger: { kind, rule: "0 8 * * mon", zone: browserZone() } });
    else if (kind === "idle") set({ trigger: { kind, days: 14 } });
    else if (kind === "event") set({ trigger: { kind, events: [list.events[0] ?? "post.published"] } });
  }

  async function rehearse() {
    setRehearsing(true);
    setDryError(null);
    try {
      setDry(await adminDryRunWorkflow(draft));
    } catch (err) {
      setDry(null);
      setDryError(failureReason(err, "The dry run did not work."));
    } finally {
      setRehearsing(false);
    }
  }

  const nameTaken = isNew && list.workflows.some((item) => item.name === draft.name);

  async function save() {
    setTried(true);
    if (problems.length > 0 || nameTaken) return;
    setSaving(true);
    setError(null);
    try {
      await adminSaveWorkflow(draft);
      onSaved();
    } catch (err) {
      setError(failureReason(err, "Not saved."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="ly-pn set-pn wf-editor" aria-label={isNew ? "New workflow" : `Edit ${start.name}`}>
      <h5 className="ly-pnh">
        <span>{isNew ? "New workflow" : `Edit ${start.name}`}</span>
      </h5>
      {isNew && (
        <SettingField id="wf-name" label="Name" labelFor="wf-name-input" help="Lowercase words joined by hyphens. It cannot be changed later.">
          <input
            {...fieldProps("slug")}
            id="wf-name-input"
            className="k-inp"
            maxLength={48}
            value={draft.name}
            placeholder="weekly-review"
            onChange={(event) => set({ name: nameFrom(event.target.value) })}
          />
        </SettingField>
      )}
      <SettingField id="wf-description" label="What it is for" labelFor="wf-description-input" wide>
        <input
          {...fieldProps("text")}
          id="wf-description-input"
          className="k-inp"
          maxLength={200}
          value={draft.description}
          placeholder="A short summary of the week, every Monday"
          onChange={(event) => set({ description: event.target.value })}
        />
      </SettingField>

      <SettingField id="wf-trigger" label="Starts" help="Run once now is always there, whatever you pick.">
        <Segmented value={trigger.kind} options={TRIGGER_KINDS} label="What starts it" onChange={pickTrigger} />
      </SettingField>
      {trigger.kind === "schedule" && (
        <>
          <SettingField id="wf-rule" label="Rule" labelFor="wf-rule-input" help="Minute, hour, day of month, month, day of week. For example 0 8 * * mon is Mondays at 08:00.">
            <span className="set-inline">
              <input
                {...fieldProps("code")}
                id="wf-rule-input"
                className="k-inp wf-rule"
                value={trigger.rule}
                onChange={(event) => set({ trigger: { ...trigger, rule: event.target.value } })}
              />
              {SCHEDULE_PRESETS.map((preset) => (
                <button key={preset.rule} type="button" className="k-chip sm" onClick={() => set({ trigger: { ...trigger, rule: preset.rule } })}>
                  {preset.label}
                </button>
              ))}
            </span>
          </SettingField>
          <SettingField id="wf-zone" label="Time zone" help="The rule means this zone's clock, including when the clocks change.">
            <Select ariaLabel="Time zone" value={trigger.zone} options={zones} onChange={(zone) => set({ trigger: { ...trigger, zone } })} searchable />
          </SettingField>
          <SettingField id="wf-next" label="Next five">
            <ol className="wf-next">
              {next.length === 0 ? <li>None: check the rule.</li> : next.map((at) => <li key={at}>{when(at, trigger.zone)}</li>)}
            </ol>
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
                onChange={(on) => set({ trigger: { ...trigger, events: on ? [...trigger.events, kind] : trigger.events.filter((e) => e !== kind) } })}
              >
                {eventWords(kind)}
              </Checkbox>
            ))}
          </span>
        </SettingField>
      )}
      {trigger.kind === "idle" && (
        <SettingField id="wf-idle" label="Quiet for" labelFor="wf-idle-input" help="Days a draft goes untouched. Each quiet spell starts one run; a draft that was already quiet when you turn this on is left alone.">
          <input
            {...fieldProps("decimal")}
            id="wf-idle-input"
            className="k-inp wf-money"
            value={String(trigger.days)}
            onChange={(event) => set({ trigger: { kind: "idle", days: Math.max(0, Math.round(Number.parseFloat(event.target.value) || 0)) } })}
          />
        </SettingField>
      )}
      {(trigger.kind === "state" || trigger.kind === "chained") && (
        <p className="wf-why">Starts: {triggerWords(trigger)}. This kind of start has no controls here yet; it is kept as it is.</p>
      )}
      {estimate && (
        <p className="wf-why" aria-live="polite">
          Cost estimate per run: {aboutWords(estimate.micros)}
          {estimate.assumed ? " (a guess until the steps have run once)" : ""}.
          {draft.limits.cost_micros_per_month ? ` Cap for this workflow: ${costWords(draft.limits.cost_micros_per_month)} a month.` : ""}
          {estimate.over_run_limit ? " That is over the most one run may spend." : ""}
        </p>
      )}
      {trigger.kind !== "manual" && (
        <>
          {trigger.kind === "schedule" && (
            <SettingField id="wf-missed" label="If a run is missed" help="The app was off when it came due. Run once catches up with the latest.">
              <Segmented value={draft.missed} options={MISSED_OPTIONS} label="If a run is missed" onChange={(missed) => set({ missed })} />
            </SettingField>
          )}
          <SettingField id="wf-overlap" label="If still running" help="A new run comes due while the last one has not ended.">
            <Segmented value={draft.overlap} options={OVERLAP_OPTIONS} label="If still running" onChange={(overlap) => set({ overlap })} />
          </SettingField>
        </>
      )}

      <h5 className="ly-pnh wf-steps-h">
        <span>Steps</span>
      </h5>
      <p className="wf-why">
        Write <code>{"{{previous}}"}</code> for what the step before said, <code>{"{{event}}"}</code> for the event, and <code>{"{{trigger}}"}</code>, <code>{"{{when}}"}</code> or <code>{"{{workflow}}"}</code>.
      </p>
      {draft.steps.map((step, index) => (
        <div key={step.id} className="wf-step">
          <div className="wf-step-h">
            <b>
              {index + 1}. {stepSummary(step)}
            </b>
            <span>
              <button type="button" className="k-btn xs" disabled={index === 0} onClick={() => move(index, -1)}>
                Up
              </button>
              <button type="button" className="k-btn xs" disabled={index === draft.steps.length - 1} onClick={() => move(index, 1)}>
                Down
              </button>
              <button type="button" className="k-btn xs" disabled={draft.steps.length === 1} onClick={() => set({ steps: draft.steps.filter((_, i) => i !== index) })}>
                Remove
              </button>
            </span>
          </div>
          {!isEditable(step) ? (
            <small className="wf-why">Kept as it is; the canvas will edit this kind of step.</small>
          ) : step.kind === "agent" ? (
            <>
              <Select ariaLabel={`Agent for step ${index + 1}`} value={step.agent ?? ""} options={agentOptions} onChange={(agent) => setStep(index, { ...step, agent: agent || null })} />
              <textarea
                {...areaProps("chat", { autoCapitalize: "sentences" })}
                className="k-inp set-area"
                rows={4}
                aria-label={`What to ask in step ${index + 1}`}
                placeholder="Look at the drafts I have not touched for two weeks and say which are worth finishing."
                value={step.prompt}
                onChange={(event) => setStep(index, { ...step, prompt: event.target.value })}
              />
            </>
          ) : (
            <>
              <input
                {...fieldProps("text")}
                className="k-inp"
                aria-label={`Headline for step ${index + 1}`}
                placeholder="Weekly review"
                value={step.title}
                onChange={(event) => setStep(index, { ...step, title: event.target.value })}
              />
              <textarea
                {...areaProps("text")}
                className="k-inp set-area"
                rows={3}
                aria-label={`Text for step ${index + 1}`}
                placeholder="{{previous}}"
                value={step.body}
                onChange={(event) => setStep(index, { ...step, body: event.target.value })}
              />
              <input
                {...fieldProps("code")}
                className="k-inp"
                aria-label={`Where the notice leads, step ${index + 1}`}
                placeholder="/admin/assistant"
                value={step.href ?? ""}
                onChange={(event) => setStep(index, { ...step, href: event.target.value || null })}
              />
            </>
          )}
        </div>
      ))}
      {draft.steps.length < 8 && (
        <div className="wf-actions">
          <button type="button" className="k-btn" onClick={() => set({ steps: [...draft.steps, { kind: "agent", id: nextStepId(draft.steps), agent: null, prompt: "" }] })}>
            Add a question
          </button>
          <button type="button" className="k-btn" onClick={() => set({ steps: [...draft.steps, { kind: "notify", id: nextStepId(draft.steps), title: "", body: "{{previous}}", href: "/admin/assistant" }] })}>
            Add a notice
          </button>
        </div>
      )}

      <SettingField id="wf-cap-run" label="Most one run may spend" labelFor="wf-cap-run-input" help="In dollars. Empty means only your monthly cap in Settings → AI applies.">
        <input
          {...fieldProps("decimal")}
          id="wf-cap-run-input"
          className="k-inp wf-money"
          value={microsToDollars(draft.limits.cost_micros_per_run)}
          placeholder="0.10"
          onChange={(event) => set({ limits: { ...draft.limits, cost_micros_per_run: dollarsToMicros(event.target.value) } })}
        />
      </SettingField>
      <SettingField id="wf-cap-month" label="Most it may spend in a month" labelFor="wf-cap-month-input" help="Once it is used up, runs fail with that reason until next month.">
        <input
          {...fieldProps("decimal")}
          id="wf-cap-month-input"
          className="k-inp wf-money"
          value={microsToDollars(draft.limits.cost_micros_per_month)}
          placeholder="0.40"
          onChange={(event) => set({ limits: { ...draft.limits, cost_micros_per_month: dollarsToMicros(event.target.value) } })}
        />
      </SettingField>

      {tried && (problems.length > 0 || nameTaken) && (
        <ul className="wf-problems" role="alert">
          {nameTaken && <li>A workflow called {draft.name} already exists: pick another name, or edit that one.</li>}
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      )}
      {(dry || dryError) && <DryRunResult dry={dry} error={dryError} limitMicros={draft.limits.cost_micros_per_month} />}
      {error && (
        <p className="wf-error" role="alert">
          {error}
        </p>
      )}
      <div className="wf-actions">
        <button type="button" className="k-btn pri" disabled={saving} onClick={() => void save()}>
          {isNew ? "Save workflow" : "Save changes"}
        </button>
        <button type="button" className="k-btn" disabled={rehearsing || problems.length > 0} onClick={() => void rehearse()}>
          Dry run
        </button>
        <button type="button" className="k-btn" onClick={onClose}>
          Cancel
        </button>
      </div>
    </section>
  );
}
