"use client";

import { areaProps, fieldProps } from "@/lib/fieldKinds";
import { Select } from "@/components/ui/Select";
import {
  COMPARE_OPS,
  KINDS_AT,
  MAX_ARM_STEPS,
  MAX_MAP_ITEMS,
  MAX_TRIES,
  MAX_WAIT_MINUTES,
  STEP_KINDS,
  conditionsOf,
  kindWords,
  minutesWords,
  newStep,
  offeredBy,
  predicateFrom,
  predicateIsFlat,
  predicateWords,
  type CheckView,
  type Offered,
  type Place,
  type Predicate,
  type StepKind,
  type WorkflowStep,
} from "../../../lib/admin/workflows";
import Segmented from "../../ui/Segmented";

/** What an editor of steps needs to know about the site and the workflow around it. */
export interface StepsContext {
  checks: CheckView[];
  agents: string[];
  /** Whether the trigger carries something that happened, so `{{event}}` and the event's document exist. */
  hasEvent: boolean;
  /** Every step of the workflow, for ids that are not taken. */
  root: WorkflowStep[];
}

const toInt = (text: string, least: number, most: number): number => Math.min(most, Math.max(least, Math.round(Number.parseFloat(text) || 0)));

/** An ordered list of steps with the controls to add, move and remove them. */
export function StepList({
  steps,
  onChange,
  ctx,
  place,
  earlier,
  limit,
  label,
}: {
  steps: WorkflowStep[];
  onChange: (steps: WorkflowStep[]) => void;
  ctx: StepsContext;
  place: Place;
  /** What the steps before this list offer. */
  earlier: Offered;
  limit: number;
  label: string;
}) {
  const move = (index: number, by: number) => {
    const next = [...steps];
    const [taken] = next.splice(index, 1);
    next.splice(index + by, 0, taken);
    onChange(next);
  };
  const kinds = STEP_KINDS.filter((kind) => KINDS_AT[place].includes(kind.value));
  return (
    <div className="wf-list" role="group" aria-label={label}>
      {steps.map((step, index) => (
        <div key={step.id} className="wf-step" data-kind={step.kind}>
          <div className="wf-step-h">
            <b>
              {index + 1}. {kindWords(step.kind)}
            </b>
            <span>
              <button type="button" className="k-btn xs" disabled={index === 0} aria-label={`Move step ${index + 1} up`} onClick={() => move(index, -1)}>
                Up
              </button>
              <button type="button" className="k-btn xs" disabled={index === steps.length - 1} aria-label={`Move step ${index + 1} down`} onClick={() => move(index, 1)}>
                Down
              </button>
              <button
                type="button"
                className="k-btn xs"
                disabled={place === "top" && steps.length === 1}
                aria-label={`Remove step ${index + 1}`}
                onClick={() => onChange(steps.filter((_, i) => i !== index))}
              >
                Remove
              </button>
            </span>
          </div>
          <StepFields
            step={step}
            onChange={(changed) => onChange(steps.map((s, i) => (i === index ? changed : s)))}
            ctx={ctx}
            place={place}
            offered={offeredBy(steps, index, ctx.checks, earlier)}
            number={index + 1}
          />
        </div>
      ))}
      {steps.length < limit && (
        <div className="wf-actions" role="group" aria-label={`Add to ${label}`}>
          {kinds.map((kind) => (
            <button
              key={kind.value}
              type="button"
              className="k-btn xs"
              aria-label={`Add: ${kind.label}. ${kind.help}`}
              onClick={() => onChange([...steps, newStep(kind.value, ctx.root, ctx.checks)])}
            >
              {kind.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The fields of one step, whatever its kind; the list editor and the canvas's inspector both show them. */
export function StepFields({
  step,
  onChange,
  ctx,
  place,
  offered,
  number,
}: {
  step: WorkflowStep;
  onChange: (step: WorkflowStep) => void;
  ctx: StepsContext;
  place: Place;
  offered: Offered;
  number: number;
}) {
  const name = `step ${number}`;
  switch (step.kind) {
    case "agent":
      return (
        <>
          <Select
            ariaLabel={`Agent for ${name}`}
            value={step.agent ?? ""}
            options={[{ value: "", label: "The assistant" }, ...ctx.agents.map((agent) => ({ value: agent, label: agent }))]}
            onChange={(agent) => onChange({ ...step, agent: agent || null })}
          />
          <textarea
            {...areaProps("chat", { autoCapitalize: "sentences" })}
            className="k-inp set-area"
            rows={4}
            aria-label={`What to ask in ${name}`}
            placeholder="Look at the drafts I have not touched for two weeks and say which are worth finishing."
            value={step.prompt}
            onChange={(event) => onChange({ ...step, prompt: event.target.value })}
          />
        </>
      );
    case "notify":
      return (
        <>
          <input
            {...fieldProps("text")}
            className="k-inp"
            aria-label={`Headline for ${name}`}
            placeholder="Weekly review"
            value={step.title}
            onChange={(event) => onChange({ ...step, title: event.target.value })}
          />
          <textarea
            {...areaProps("text")}
            className="k-inp set-area"
            rows={3}
            aria-label={`Text for ${name}`}
            placeholder="{{previous}}"
            value={step.body}
            onChange={(event) => onChange({ ...step, body: event.target.value })}
          />
          <input
            {...fieldProps("code")}
            className="k-inp"
            aria-label={`Where the notice leads, ${name}`}
            placeholder="/admin/assistant"
            value={step.href ?? ""}
            onChange={(event) => onChange({ ...step, href: event.target.value || null })}
          />
        </>
      );
    case "check": {
      const check = ctx.checks.find((candidate) => candidate.name === step.check);
      return (
        <>
          <Select
            ariaLabel={`What to check in ${name}`}
            value={step.check}
            options={ctx.checks.map((candidate) => ({ value: candidate.name, label: candidate.name, detail: candidate.facts.join(", ") }))}
            onChange={(picked) => onChange({ ...step, check: picked, args: {} })}
          />
          {check && check.args.length > 0 && (
            <div className="wf-grid">
              {check.args.map((arg) => (
                <label key={arg.name} className="wf-lab">
                  <span>{arg.name}</span>
                  <input
                    {...fieldProps("decimal")}
                    className="k-inp wf-num"
                    placeholder={String(arg.default)}
                    value={step.args?.[arg.name] ?? ""}
                    onChange={(event) => {
                      const { [arg.name]: _dropped, ...rest } = step.args ?? {};
                      const value = Math.round(Number.parseFloat(event.target.value));
                      onChange({ ...step, args: Number.isFinite(value) ? { ...rest, [arg.name]: value } : rest });
                    }}
                  />
                </label>
              ))}
            </div>
          )}
          <small className="wf-why">
            Finds {check ? check.facts.join(", ") : "nothing yet"}
            {check?.lists_items ? ", and a list a For each step can walk" : ""}. No model, no cost.
          </small>
        </>
      );
    }
    case "wait":
      return (
        <label className="wf-lab">
          <span>Minutes to wait · {minutesWords(step.minutes)}</span>
          <input
            {...fieldProps("decimal")}
            className="k-inp wf-num"
            aria-label={`Minutes to wait in ${name}`}
            value={String(step.minutes)}
            onChange={(event) => onChange({ ...step, minutes: toInt(event.target.value, 1, MAX_WAIT_MINUTES) })}
          />
          <small className="wf-why">Up to 7 days. The run is stored and holds nothing open while it waits.</small>
        </label>
      );
    case "branch":
      return (
        <>
          <PredicateEditor value={step.when} offered={offered} onChange={(when) => onChange({ ...step, when })} name={name} />
          <b className="wf-arm-h">Then</b>
          <div className="wf-arm">
            <StepList
              steps={step.then}
              onChange={(then) => onChange({ ...step, then })}
              ctx={ctx}
              place="arm"
              earlier={offered}
              limit={MAX_ARM_STEPS}
              label={`Then, ${name}`}
            />
          </div>
          <b className="wf-arm-h">Otherwise</b>
          <div className="wf-arm">
            <StepList
              steps={step.otherwise}
              onChange={(otherwise) => onChange({ ...step, otherwise })}
              ctx={ctx}
              place="arm"
              earlier={offered}
              limit={MAX_ARM_STEPS}
              label={`Otherwise, ${name}`}
            />
          </div>
        </>
      );
    case "map":
      return (
        <>
          <div className="wf-grid">
            <label className="wf-lab">
              <span>For each item of</span>
              <Select
                ariaLabel={`List to walk in ${name}`}
                value={step.over}
                placeholder="A check that finds a list"
                options={offered.lists.map((id) => ({ value: id, label: id }))}
                onChange={(over) => onChange({ ...step, over })}
              />
            </label>
            <label className="wf-lab">
              <span>At most</span>
              <input
                {...fieldProps("decimal")}
                className="k-inp wf-num"
                aria-label={`Most items in ${name}`}
                value={String(step.max)}
                onChange={(event) => onChange({ ...step, max: toInt(event.target.value, 1, MAX_MAP_ITEMS) })}
              />
            </label>
          </div>
          <small className="wf-why">
            Inside it <code>{"{{item}}"}</code> is the document. The list is cut at the cap, up to {MAX_MAP_ITEMS}.
          </small>
          <StepBody step={step.body} onChange={(body) => onChange({ ...step, body })} ctx={ctx} place="map" offered={offered} name={name} />
        </>
      );
    case "retry":
      return (
        <>
          <div className="wf-grid">
            <label className="wf-lab">
              <span>Tries in all</span>
              <input
                {...fieldProps("decimal")}
                className="k-inp wf-num"
                aria-label={`Tries in ${name}`}
                value={String(step.attempts)}
                onChange={(event) => onChange({ ...step, attempts: toInt(event.target.value, 2, MAX_TRIES) })}
              />
            </label>
            <label className="wf-lab">
              <span>First pause, seconds</span>
              <input
                {...fieldProps("decimal")}
                className="k-inp wf-num"
                aria-label={`First pause in ${name}`}
                value={String(step.backoff_seconds)}
                onChange={(event) => onChange({ ...step, backoff_seconds: toInt(event.target.value, 1, 60) })}
              />
            </label>
          </div>
          <small className="wf-why">Only a failing or busy provider is tried again; each pause doubles.</small>
          <StepBody step={step.body} onChange={(body) => onChange({ ...step, body })} ctx={ctx} place="retry" offered={offered} name={name} />
        </>
      );
    case "prepare":
      return (
        <>
          <Segmented
            label={`Dialog for ${name}`}
            value={step.dialog}
            options={[
              { value: "schedule", label: "Schedule" },
              { value: "publish", label: "Publish" },
            ]}
            onChange={(dialog) => onChange({ ...step, dialog })}
          />
          <Select
            ariaLabel={`Which document for ${name}`}
            value={step.document.from === "check" ? `check:${step.document.check}` : step.document.from}
            options={[
              ...(ctx.hasEvent ? [{ value: "event", label: "The document the event is about" }] : []),
              ...offered.lists.map((id) => ({ value: `check:${id}`, label: `The first document ${id} found` })),
              ...(place === "map" ? [{ value: "item", label: "The document this map is on" }] : []),
            ]}
            onChange={(picked) =>
              onChange({
                ...step,
                document: picked.startsWith("check:") ? { from: "check", check: picked.slice(6) } : { from: picked === "item" ? "item" : "event" },
              })
            }
          />
          <small className="wf-why">It opens the document with the dialog filled in. The last press is always yours.</small>
        </>
      );
  }
}

/** The single step inside a map or a retry, with the kinds that may stand there. */
function StepBody({
  step,
  onChange,
  ctx,
  place,
  offered,
  name,
}: {
  step: WorkflowStep;
  onChange: (step: WorkflowStep) => void;
  ctx: StepsContext;
  place: "map" | "retry";
  offered: Offered;
  name: string;
}) {
  const kinds = STEP_KINDS.filter((kind) => KINDS_AT[place].includes(kind.value));
  return (
    <div className="wf-arm">
      <Select
        ariaLabel={`What ${name} repeats`}
        value={step.kind}
        options={kinds.map((kind) => ({ value: kind.value, label: kind.label }))}
        onChange={(kind) => {
          if (kind !== step.kind) onChange({ ...newStep(kind as StepKind, ctx.root, ctx.checks), id: step.id });
        }}
      />
      <StepFields step={step} onChange={onChange} ctx={ctx} place={place} offered={offered} number={0} />
    </div>
  );
}

/** A question over facts: comparisons joined by all or any. Deeper nesting is kept as written and shown in words. */
export function PredicateEditor({ value, offered, onChange, name }: { value: Predicate; offered: Offered; onChange: (p: Predicate) => void; name: string }) {
  if (!predicateIsFlat(value)) {
    return <small className="wf-why">If {predicateWords(value)}. This question is kept as it is.</small>;
  }
  const { joiner, rows } = conditionsOf(value);
  const facts = offered.facts.length > 0 ? offered.facts : rows.map((row) => row.fact).filter(Boolean);
  const set = (next: typeof rows, how = joiner) => onChange(predicateFrom(how, next));
  return (
    <div className="wf-cond" role="group" aria-label={`Question for ${name}`}>
      {rows.map((row, index) => (
        <div key={index} className="wf-grid wf-cond-row">
          <Select
            ariaLabel={`Fact ${index + 1} in ${name}`}
            value={row.fact}
            placeholder="A number a check found"
            options={facts.map((fact) => ({ value: fact, label: fact }))}
            onChange={(fact) => set(rows.map((r, i) => (i === index ? { ...r, fact } : r)))}
          />
          <Select
            ariaLabel={`Comparison ${index + 1} in ${name}`}
            value={row.op}
            options={COMPARE_OPS}
            onChange={(op) => set(rows.map((r, i) => (i === index ? { ...r, op: op as typeof row.op } : r)))}
          />
          <input
            {...fieldProps("decimal")}
            className="k-inp wf-num"
            aria-label={`Number ${index + 1} in ${name}`}
            value={String(row.value)}
            onChange={(event) => set(rows.map((r, i) => (i === index ? { ...r, value: Math.round(Number.parseFloat(event.target.value) || 0) } : r)))}
          />
          {rows.length > 1 && (
            <button type="button" className="k-btn xs" aria-label={`Remove condition ${index + 1}`} onClick={() => set(rows.filter((_, i) => i !== index))}>
              Remove
            </button>
          )}
        </div>
      ))}
      <div className="wf-actions">
        {rows.length < 3 && (
          <button type="button" className="k-btn xs" onClick={() => set([...rows, { kind: "compare", fact: facts[0] ?? "", op: "gt", value: 0 }])}>
            Add a condition
          </button>
        )}
        {rows.length > 1 && (
          <Segmented
            label={`How the conditions of ${name} combine`}
            value={joiner}
            options={[
              { value: "all", label: "All of them" },
              { value: "any", label: "Any of them" },
            ]}
            onChange={(how) => set(rows, how)}
          />
        )}
      </div>
    </div>
  );
}
