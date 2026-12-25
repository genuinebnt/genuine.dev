"use client";

import { areaProps, fieldProps } from "@/lib/fieldKinds";
import { useEffect, useRef, useState } from "react";
import type { SeriesFields } from "../../../lib/admin/client";
import {
  ARROW_GLYPHS,
  COMPLETION_LIMIT,
  type ArrowGlyph,
  OUTCOME_LIMITS,
  blankOutcome,
  nextStep,
  outcomeProblem,
  plannedFromText,
} from "../../../lib/adminSeries";
import type { BoxTone, DiagramToken, SeriesOutcome, SeriesRecord } from "../../../lib/series";
import { SeriesOutcomes } from "../../series/SeriesOutcomes";
import { Select } from "@/components/ui/Select";
import type { FormValues } from "../../../lib/admin/editWithAi";
import EditWithAi from "../editAi/EditWithAi";
import { rebaseDraft } from "../../../lib/admin/settingsDraft";
import CloseIcon from "../../ui/CloseIcon";
import ErrorNote from "../../ui/ErrorNote";

const TONES: BoxTone[] = ["plain", "outline", "filled", "violet", "green", "bad", "dashed"];

/**
 * A series' own fields, as the series page shows them: name, description,
 * whether it's finished, the parts still to write, the completion card's
 * sentence, and up to six "what you'll be able to do" cards, each with a small
 * diagram of boxes and arrows. The preview under the cards is the series page's
 * own component.
 */
export default function SeriesForm({
  initial,
  partCount = 0,
  onSave,
  onCancel,
  onDelete,
}: {
  initial: SeriesRecord | null;
  /** Written parts, so an outcome can name any part up to the last planned one. */
  partCount?: number;
  onSave: (fields: SeriesFields) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [status, setStatus] = useState<SeriesRecord["status"]>(initial?.status ?? "in_progress");
  const [planned, setPlanned] = useState((initial?.planned_parts ?? []).join("\n"));
  const [completion, setCompletion] = useState(initial?.completion ?? "");
  const [outcomes, setOutcomes] = useState<SeriesOutcome[]>(initial?.outcomes ?? []);
  const [saving, setSaving] = useState(false);

  // The series changed under the open form (the assistant edited it): what was typed stays, the other fields follow.
  const known = useRef(initial);
  useEffect(() => {
    const was = known.current;
    known.current = initial;
    if (!was || !initial || was === initial) return;
    setName((typed) => rebaseDraft(was.name, typed, initial.name));
    setDescription((typed) => rebaseDraft(was.description, typed, initial.description));
    setStatus((typed) => rebaseDraft(was.status, typed, initial.status));
    setPlanned((typed) => rebaseDraft(was.planned_parts.join("\n"), typed, initial.planned_parts.join("\n")));
    setCompletion((typed) => rebaseDraft(was.completion, typed, initial.completion));
    setOutcomes((typed) => rebaseDraft(was.outcomes, typed, initial.outcomes));
  }, [initial]);

  const lastPart = Math.max(1, partCount + plannedFromText(planned).length);
  const problems = outcomes.map(outcomeProblem);
  const ready = name.trim().length > 0 && problems.every((p) => p === null);

  const editOutcome = (i: number, change: Partial<SeriesOutcome>) =>
    setOutcomes((all) => all.map((o, j) => (j === i ? { ...o, ...change } : o)));
  const editStep = (i: number, k: number, step: DiagramToken) =>
    editOutcome(i, { diagram: outcomes[i].diagram.map((t, j) => (j === k ? step : t)) });

  const applyAi = (changes: FormValues) => {
    if (changes.name !== undefined) setName(changes.name);
    if (changes.description !== undefined) setDescription(changes.description);
    if (changes.completion !== undefined) setCompletion(changes.completion);
    if (changes.planned_parts !== undefined) setPlanned(changes.planned_parts);
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setSaving(true);
    await onSave({ name, description, status, planned_parts: plannedFromText(planned), outcomes, completion });
    setSaving(false);
  }

  return (
    <form className="lb-sform" onSubmit={submit} aria-label={initial ? `Edit ${initial.name}` : "New series"}>
      <EditWithAi kind="series" values={{ name, description, completion, planned_parts: planned }} onChange={applyAi} />
      <div className="lb-sform-row">
        <div className="k-fld">
          <label htmlFor="sf-name">Name</label>
          <input {...fieldProps("text")} id="sf-name" className="k-inp" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div className="k-fld">
          <span className="k-fld-l">Status</span>
          <div className="k-seg">
            <button type="button" className={status === "in_progress" ? "on" : ""} onClick={() => setStatus("in_progress")}>
              In progress
            </button>
            <button
              type="button"
              className={status === "complete" ? "on" : ""}
              style={{ "--c": "var(--grn)" } as React.CSSProperties}
              onClick={() => setStatus("complete")}
            >
              Complete
            </button>
          </div>
        </div>
      </div>
      <div className="k-fld">
        <label htmlFor="sf-desc">Description</label>
        <textarea {...areaProps("text")} id="sf-desc" className="k-inp lb-ta" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      <div className="k-fld">
        <label htmlFor="sf-planned">Planned parts · one title a line</label>
        <textarea {...areaProps("text")} id="sf-planned" className="k-inp lb-ta" rows={2} value={planned} onChange={(e) => setPlanned(e.target.value)} />
      </div>

      <div className="k-fld">
        <label htmlFor="sf-done">When finished · one sentence for the completion card</label>
        <textarea {...areaProps("text")}
          id="sf-done"
          className="k-inp lb-ta"
          rows={2}
          placeholder="You can now build a queue, …"
          value={completion}
          maxLength={COMPLETION_LIMIT}
          onChange={(e) => setCompletion(e.target.value)}
        />
      </div>

      <div className="k-fld">
        <span className="k-fld-l">
          What you&rsquo;ll be able to do · {outcomes.length}/{OUTCOME_LIMITS.outcomes}
        </span>
        <div className="lb-ocs">
          {outcomes.map((outcome, i) => (
            <fieldset className="lb-oc" key={i}>
              <legend className="k-cap">Card {i + 1}</legend>
              <div className="lb-oc-head">
                <input {...fieldProps("text")}
                  className="k-inp"
                  aria-label="Label"
                  placeholder="Label"
                  value={outcome.label}
                  maxLength={OUTCOME_LIMITS.label}
                  onChange={(e) => editOutcome(i, { label: e.target.value })}
                />
                <Select
                  ariaLabel="From part"
                  value={String(outcome.part)}
                  onChange={(part) => editOutcome(i, { part: Number(part) })}
                  options={Array.from({ length: Math.max(lastPart, outcome.part) }, (_, n) => ({ value: String(n + 1), label: `Part ${n + 1}` }))}
                />
                <button type="button" className="k-btn ghost xs" onClick={() => setOutcomes((all) => all.filter((_, j) => j !== i))}>
                  Remove
                </button>
              </div>
              <textarea {...areaProps("text")}
                className="k-inp lb-ta"
                rows={2}
                aria-label="What the reader can do"
                placeholder="What the reader can do after this part"
                value={outcome.text}
                maxLength={OUTCOME_LIMITS.text}
                onChange={(e) => editOutcome(i, { text: e.target.value })}
              />
              <div className="lb-dsteps" aria-label="Diagram">
                {outcome.diagram.map((step, k) => (
                  <span className="lb-dstep" key={k}>
                    {step.kind === "box" ? (
                      <>
                        <input {...fieldProps("text")}
                          className="k-inp mono"
                          aria-label={`Box ${k + 1}`}
                          value={step.text}
                          maxLength={OUTCOME_LIMITS.box}
                          onChange={(e) => editStep(i, k, { ...step, text: e.target.value })}
                        />
                        <Select
                          ariaLabel={`Box ${k + 1} style`}
                          value={step.tone}
                          onChange={(tone) => editStep(i, k, { ...step, tone: tone as BoxTone })}
                          options={TONES.map((tone) => ({ value: tone, label: tone }))}
                        />
                      </>
                    ) : (
                      <Select
                        ariaLabel={`Arrow ${k + 1}`}
                        value={step.glyph}
                        onChange={(glyph) => editStep(i, k, { kind: "arrow", glyph: glyph as ArrowGlyph })}
                        options={ARROW_GLYPHS.map((glyph) => ({ value: glyph, label: glyph }))}
                      />
                    )}
                    <button
                      type="button"
                      className="lb-more"
                      aria-label={`Remove step ${k + 1}`}
                      onClick={() => editOutcome(i, { diagram: outcome.diagram.filter((_, j) => j !== k) })}
                    >
                      <CloseIcon size={14} />
                    </button>
                  </span>
                ))}
                <button
                  type="button"
                  className="k-btn ghost xs"
                  disabled={outcome.diagram.length >= OUTCOME_LIMITS.steps}
                  onClick={() => editOutcome(i, { diagram: [...outcome.diagram, nextStep(outcome.diagram)] })}
                >
                  + {nextStep(outcome.diagram).kind}
                </button>
              </div>
              {problems[i] && <ErrorNote>{problems[i]}</ErrorNote>}
            </fieldset>
          ))}
          {outcomes.length < OUTCOME_LIMITS.outcomes && (
            <button
              type="button"
              className="lb-more-cards"
              onClick={() => setOutcomes((all) => [...all, blankOutcome(Math.min(all.length + 1, lastPart))])}
            >
              + Add a card
            </button>
          )}
        </div>
      </div>
      {outcomes.length > 0 && problems.every((p) => p === null) && (
        <div className="lb-oc-preview">
          <SeriesOutcomes outcomes={outcomes} />
        </div>
      )}

      <div className="lb-sform-foot">
        {onDelete && (
          <button type="button" className="k-btn xs bad" onClick={onDelete}>
            Delete series
          </button>
        )}
        <span style={{ flex: 1 }} />
        <button type="button" className="k-btn ghost xs" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="k-btn xs fg" disabled={!ready || saving}>
          {saving ? "Saving…" : initial ? "Save series" : "Create series"}
        </button>
      </div>
    </form>
  );
}
