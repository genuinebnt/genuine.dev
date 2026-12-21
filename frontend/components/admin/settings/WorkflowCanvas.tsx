"use client";

import { useState } from "react";
import { changeList, layout, locate, nodeWords, replaceStep } from "../../../lib/admin/workflowCanvas";
import { KINDS_AT, MAX_ARM_STEPS, MAX_STEPS, STEP_KINDS, kindWords, newStep, type WorkflowStep } from "../../../lib/admin/workflows";
import { StepFields, type StepsContext } from "./WorkflowSteps";

const NODE_W = 176;
const NODE_H = 62;
const GAP_X = 44;
const GAP_Y = 26;
const PAD = 18;

const x = (col: number) => PAD + col * (NODE_W + GAP_X);
const y = (row: number) => PAD + row * (NODE_H + GAP_Y);

/**
 * The steps as boxes joined by lines, in the order they run: a branch's two ways stack and meet again after it. Pick a
 * box to edit it below; the lists in the other view change the same steps.
 */
export default function WorkflowCanvas({ steps, onChange, ctx, when }: { steps: WorkflowStep[]; onChange: (steps: WorkflowStep[]) => void; ctx: StepsContext; when: string }) {
  const [picked, setPicked] = useState<string | null>(steps[0]?.id ?? null);
  const canvas = layout(steps);
  const byId = new Map(canvas.nodes.map((node) => [node.id, node]));
  const selected = picked ? locate(steps, picked, ctx.checks) : null;
  const width = PAD * 2 + canvas.columns * NODE_W + Math.max(0, canvas.columns - 1) * GAP_X;
  const height = PAD * 2 + canvas.rows * NODE_H + Math.max(0, canvas.rows - 1) * GAP_Y;

  const siblings = selected?.siblings ?? null;
  const limit = selected?.place === "top" ? MAX_STEPS : MAX_ARM_STEPS;
  const move = (by: number) => {
    if (!selected || !siblings) return;
    onChange(
      changeList(steps, selected.step.id, (list) => {
        const next = [...list];
        const [taken] = next.splice(selected.index, 1);
        next.splice(selected.index + by, 0, taken);
        return next;
      }),
    );
  };
  const remove = () => {
    if (!selected || !siblings) return;
    const neighbour = siblings[selected.index + 1] ?? siblings[selected.index - 1] ?? null;
    onChange(changeList(steps, selected.step.id, (list) => list.filter((step) => step.id !== selected.step.id)));
    setPicked(neighbour?.id ?? null);
  };
  const addAfter = (kind: (typeof STEP_KINDS)[number]["value"]) => {
    const made = newStep(kind, steps, ctx.checks);
    if (selected && siblings) {
      onChange(
        changeList(steps, selected.step.id, (list) => {
          const next = [...list];
          next.splice(selected.index + 1, 0, made);
          return next;
        }),
      );
    } else onChange([...steps, made]);
    setPicked(made.id);
  };
  const addPlace = selected && siblings ? selected.place : "top";
  const addKinds = STEP_KINDS.filter((kind) => KINDS_AT[addPlace].includes(kind.value));
  const canAdd = siblings ? siblings.length < limit : steps.length < MAX_STEPS;

  return (
    <div className="wfc">
      <div className="wfc-scroll">
        <div className="wfc-board" style={{ inlineSize: width, blockSize: height + 34 }}>
          <p className="wfc-when">
            <span>When</span> <b>{when}</b>
          </p>
          <svg className="wfc-lines" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" style={{ insetBlockStart: 34 }}>
            {canvas.edges.map((edge) => {
              const from = byId.get(edge.from);
              const to = byId.get(edge.to);
              if (!from || !to) return null;
              const x1 = x(from.col) + NODE_W;
              const y1 = y(from.row) + NODE_H / 2;
              const x2 = x(to.col);
              const y2 = y(to.row) + NODE_H / 2;
              const bend = (x2 - x1) / 2;
              return (
                <g key={`${edge.from}>${edge.to}`}>
                  <path className={edge.from === picked || edge.to === picked ? "on" : undefined} d={`M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`} />
                  {edge.label && (
                    <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 5} textAnchor="middle">
                      {edge.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          {canvas.nodes.map((node) => {
            const style = { insetInlineStart: x(node.col), insetBlockStart: y(node.row) + 34, inlineSize: NODE_W, blockSize: NODE_H };
            if (node.kind === "empty") {
              return (
                <span key={node.id} className="wfc-node empty" style={style}>
                  Nothing
                </span>
              );
            }
            const step = locate(steps, node.id, ctx.checks)?.step;
            if (!step) return null;
            const words = nodeWords(step);
            return (
              <button key={node.id} type="button" className={`wfc-node${node.id === picked ? " sel" : ""}`} data-kind={step.kind} style={style} aria-pressed={node.id === picked} onClick={() => setPicked(node.id)}>
                <span className="wfc-k">{words.title}</span>
                <b>{words.detail}</b>
              </button>
            );
          })}
        </div>
      </div>

      {selected ? (
        <div className="wfc-insp" role="group" aria-label={`Edit ${kindWords(selected.step.kind)}`}>
          <div className="wf-step-h">
            <b>{kindWords(selected.step.kind)}</b>
            <span>
              {siblings && (
                <>
                  <button type="button" className="k-btn xs" disabled={selected.index === 0} aria-label="Move this step earlier" onClick={() => move(-1)}>
                    Earlier
                  </button>
                  <button type="button" className="k-btn xs" disabled={selected.index === siblings.length - 1} aria-label="Move this step later" onClick={() => move(1)}>
                    Later
                  </button>
                  <button type="button" className="k-btn xs" disabled={selected.place === "top" && siblings.length === 1} aria-label="Remove this step" onClick={remove}>
                    Remove
                  </button>
                </>
              )}
            </span>
          </div>
          <StepFields
            step={selected.step}
            onChange={(changed) => onChange(replaceStep(steps, selected.step.id, changed))}
            ctx={ctx}
            place={selected.place}
            offered={selected.offered}
            number={selected.index + 1}
          />
        </div>
      ) : (
        <p className="wf-why">Pick a box to edit it, or add a step.</p>
      )}

      {canAdd && (
        <div className="wf-actions" role="group" aria-label={selected && siblings ? "Add a step after this one" : "Add a step"}>
          {addKinds.map((kind) => (
            <button key={kind.value} type="button" className="k-btn xs" aria-label={`Add: ${kind.label}. ${kind.help}`} onClick={() => addAfter(kind.value)}>
              {selected && siblings ? "After: " : ""}
              {kind.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
