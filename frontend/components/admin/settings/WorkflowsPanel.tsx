import { areaProps, fieldProps } from "@/lib/fieldKinds";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { Select } from "@/components/ui/Select";
import { useCallback, useEffect, useState } from "react";
import { failureReason } from "../../../lib/admin/client";
import { draftPrompt, parseDraft } from "../../../lib/admin/workflowDraft";
import { askAssistant } from "../../../lib/agent/ask";
import { aiErrorMessage } from "../../../lib/editor/aiErrorMessage";
import { openAssistant } from "../../../lib/agent/dock";
import {
  MISSED_OPTIONS,
  OVERLAP_OPTIONS,
  adminDeleteWorkflow,
  adminDryRunWorkflow,
  adminMakeToken,
  adminPreviewWorkflow,
  adminRevokeToken,
  adminRunWorkflow,
  adminSaveWorkflow,
  adminSwitchWorkflow,
  adminWorkflows,
  aboutWords,
  blankWorkflow,
  freeName,
  browserZone,
  costWords,
  dollarsToMicros,
  microsToDollars,
  nameFrom,
  slotWords,
  startFrom,
  triggerWords,
  whenWords as when,
  type DryRun,
  type Estimate,
  type Workflow,
  type WorkflowItem,
  type WorkflowList,
  type WorkflowSlot,
} from "../../../lib/admin/workflows";
import { Switch } from "./controls";
import Segmented from "../../ui/Segmented";
import SettingField from "./SettingField";
import WorkflowSwitchesPanel from "./WorkflowSwitches";
import WorkflowTrigger from "./WorkflowTrigger";
import WorkflowVersions from "./WorkflowVersions";
import WorkflowCanvas from "./WorkflowCanvas";
import { StepList } from "./WorkflowSteps";

/** Settings → Workflows (docs/redesign Agent board, "Workflows · scheduling"): saved routines and when they run. */
/** A first draft often holds a name the site does not have; the server's own reasons, given back once, mostly settle it. What is still wrong is shown in the editor. */
async function corrected(described: string, list: WorkflowList, draft: Workflow): Promise<Workflow> {
  const { problems } = await adminPreviewWorkflow(draft);
  if (problems.length === 0) return draft;
  const answer = await askAssistant(draftPrompt(described, list, { draft, problems }), { thread: null });
  return parseDraft(answer.text) ?? draft;
}

export default function WorkflowsPanel() {
  const confirm = useConfirm();
  const [list, setList] = useState<WorkflowList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ workflow: Workflow; isNew: boolean } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [described, setDescribed] = useState("");
  const [drafting, setDrafting] = useState(false);

  /** Asks the assistant for a routine from the owner's words and opens it in the editor, unsaved and off, to read and change. */
  async function draft() {
    if (!list || !described.trim() || drafting) return;
    setDrafting(true);
    setError(null);
    try {
      const answer = await askAssistant(draftPrompt(described, list), { thread: null });
      const first = parseDraft(answer.text);
      const drafted = first && (await corrected(described, list, first));
      if (!drafted) setError("The assistant answered, but not with a routine this page can open. Say it another way, or start from a template.");
      else {
        const taken = list.workflows.map((item) => item.name);
        setEditing({ workflow: { ...drafted, name: freeName(drafted.name || "drafted-routine", taken) }, isNew: true });
        setDescribed("");
      }
    } catch (err) {
      setError(aiErrorMessage(err));
    } finally {
      setDrafting(false);
    }
  }

  const load = useCallback(() => {
    adminWorkflows().then(setList, () => setError("Couldn't load workflows."));
  }, []);
  useEffect(load, [load]);

  // A run takes a while: look again while one is going, so its row ends by itself.
  const running = list?.workflows.some((item) => item.recent.some((slot) => slot.state === "running" || slot.state === "waiting" || slot.state === "sleeping"));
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
        <SettingField id="wf-describe" label="Describe it" labelFor="wf-describe-input" wide help="The assistant drafts a routine and opens it here to read and change. Nothing is saved or switched on until you do it.">
          <span className="wf-describe">
            <textarea
              {...areaProps("chat", { autoCapitalize: "sentences" })}
              id="wf-describe-input"
              className="k-inp set-area"
              rows={2}
              maxLength={500}
              placeholder="Every Monday, tell me which drafts I have not touched for two weeks."
              value={described}
              onChange={(event) => setDescribed(event.target.value)}
            />
            <button type="button" className="k-btn" disabled={!described.trim() || drafting || !list} onClick={() => void draft()}>
              {drafting ? "Drafting…" : "Draft it"}
            </button>
          </span>
        </SettingField>
        {error && (
          <p className="wf-error" role="alert">
            {error}
          </p>
        )}
      </section>

      {list && <WorkflowSwitchesPanel key={JSON.stringify(list.switches)} saved={list.switches} onSaved={(switches) => setList({ ...list, switches })} />}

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
          onChanged={load}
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
  onChanged,
}: {
  item: WorkflowItem;
  busy: boolean;
  onSwitch: (on: boolean) => void;
  onRun: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onChanged: () => void;
}) {
  const [showVersions, setShowVersions] = useState(false);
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
        <button type="button" className="k-btn" aria-expanded={showVersions} onClick={() => setShowVersions(!showVersions)}>
          Versions
        </button>
        <button type="button" className="k-btn" onClick={onDelete}>
          Delete
        </button>
      </div>
      {item.inbound && <InboundToken name={item.name} info={item.inbound} onChanged={onChanged} />}
      {showVersions && <WorkflowVersions name={item.name} onRestored={onChanged} />}
      {(dry || dryError) && <DryRunResult dry={dry} error={dryError} limitMicros={item.workflow.limits.cost_micros_per_month} />}
      <RunHistory slots={item.recent} />
    </section>
  );
}

/** The private address of an inbound workflow, and the token that opens it. The token is shown once, when it is made. */
function InboundToken({ name, info, onChanged }: { name: string; info: NonNullable<WorkflowItem["inbound"]>; onChanged: () => void }) {
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function make() {
    setError(null);
    try {
      setToken((await adminMakeToken(name)).token);
      onChanged();
    } catch (err) {
      setError(failureReason(err, "No token made. The workflow has to be saved with the Inbound start first."));
    }
  }
  async function revoke() {
    setError(null);
    try {
      await adminRevokeToken(name);
      setToken(null);
      onChanged();
    } catch (err) {
      setError(failureReason(err, "Not revoked."));
    }
  }
  return (
    <div className="wf-inbound" aria-label="Inbound address">
      <b>Address</b>
      <code>POST {info.address}</code>
      <small className="wf-why">
        Send <code>Authorization: Bearer &lt;token&gt;</code>. At most 30 calls an hour; up to 8 KB of body, which reaches the steps as <code>{"{{event}}"}</code>, as data to read. {info.has_token ? (info.last_used_at ? `Last used ${when(info.last_used_at)}.` : "Never used yet.") : "There is no token yet."}
      </small>
      {token && (
        <p className="wf-token" role="status">
          Copy it now, it is not shown again: <code>{token}</code>
        </p>
      )}
      <div className="wf-actions">
        <button type="button" className="k-btn xs" onClick={() => void make()}>
          {info.has_token ? "Make a new token" : "Make a token"}
        </button>
        {info.has_token && (
          <button type="button" className="k-btn xs" onClick={() => void revoke()}>
            Revoke
          </button>
        )}
      </div>
      {error && (
        <p className="wf-error" role="alert">
          {error}
        </p>
      )}
    </div>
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

/** Whether a run of this trigger carries something that happened, so `{{event}}` and the event's document exist. */
function hasEvent(trigger: Workflow["trigger"]): boolean {
  return trigger.kind !== "manual" && trigger.kind !== "schedule";
}

function slotColour(state: WorkflowSlot["state"]): string {
  if (state === "done") return "var(--grn)";
  if (state === "failed") return "var(--bad)";
  if (state === "running" || state === "waiting" || state === "sleeping") return "var(--vio)";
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
  const [view, setView] = useState<"list" | "canvas">("list");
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
  const trigger = draft.trigger;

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

      <WorkflowTrigger trigger={trigger} onChange={(next) => set({ trigger: next })} list={list} self={draft.name} next={next} />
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
        <Segmented
          value={view}
          label="Show the steps as"
          options={[
            { value: "list", label: "List" },
            { value: "canvas", label: "Canvas" },
          ]}
          onChange={setView}
        />
      </h5>
      <p className="wf-why">
        Write <code>{"{{previous}}"}</code> for what the step before said, <code>{"{{event}}"}</code> for what started it, and <code>{"{{trigger}}"}</code>, <code>{"{{when}}"}</code> or <code>{"{{workflow}}"}</code>. Nothing here can publish, send or delete: Prepare only gets a dialog ready.
      </p>
      {view === "canvas" ? (
        <WorkflowCanvas
          steps={draft.steps}
          onChange={(steps) => set({ steps })}
          ctx={{ checks: list.checks, agents: list.agents, hasEvent: hasEvent(trigger), root: draft.steps }}
          when={triggerWords(trigger)}
        />
      ) : (
        <StepList
          steps={draft.steps}
          onChange={(steps) => set({ steps })}
          ctx={{ checks: list.checks, agents: list.agents, hasEvent: hasEvent(trigger), root: draft.steps }}
          place="top"
          earlier={{ facts: [], lists: [] }}
          limit={8}
          label="Steps"
        />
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
