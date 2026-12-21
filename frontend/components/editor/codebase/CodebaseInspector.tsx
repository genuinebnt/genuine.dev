"use client";

import { areaProps, fieldProps } from "@/lib/fieldKinds";
import { useMemo, useState } from "react";
import { Select } from "@/components/ui/Select";
import { setCodebaseUi, useCodebaseUi } from "../../../lib/codeProject/editorUi";
import { baseName, byteLength, findFile, MAX_BYTES, MAX_FILES, projectBytes, type CodeStep } from "../../../lib/codeProject/model";
import { checkProject } from "../../../lib/codeProject/problems";
import { canRunFile, runBlocker, suggestedEntry } from "../../../lib/codeProject/runnable";
import { parseRanges, rangesLabel, type LineRange } from "../../../lib/codeProject/ranges";
import { indexAfterMove, stepFromLines, stepIdAt } from "../../../lib/codeProject/steps";
import { iconKey } from "../../../lib/codeProject/tree";
import { TitleField } from "./TitleField";
import { useCodebase } from "./useCodebase";

const size = (bytes: number): string => (bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`);

/**
 * The Block tab for a code project (board "Authoring · the block in the editor", right panel): title, the
 * step picked in the block, how much of the limits the files use, and Checks, each with its Fix. It edits
 * through the same commands as the block's form, so both stay one document and one undo history.
 */
export function CodebaseInspector({ source, commit }: { source: string; commit: (source: string) => void }) {
  const { loaded, run } = useCodebase(source, commit);
  const ui = useCodebaseUi();
  const [problem, setProblem] = useState<string | null>(null);
  const [refusedNarration, setRefusedNarration] = useState<string | null>(null);
  const project = loaded && loaded.problems.length === 0 ? loaded.project : null;
  const checks = useMemo(() => (project ? checkProject(project) : []), [project]);
  if (!project) return null;

  const step = project.steps.find((s) => s.id === ui.stepId);
  const stepIndex = step ? project.steps.indexOf(step) : -1;
  const bytes = projectBytes(project);
  const dispatch = (commands: Parameters<typeof run>[0]) => {
    const result = run(commands);
    setProblem(result.ok ? null : result.error.message);
    return result.ok;
  };
  const moveStep = (id: string, from: number, to: number) => {
    if (!dispatch({ type: "moveStep", id, index: to })) return;
    // The block holds no step ids, so they are numbered by position again; the picked step is named by where it lands.
    if (stepIndex >= 0) setCodebaseUi({ stepId: stepIdAt(indexAfterMove(stepIndex, from, to)) });
  };
  const addStepFromLines = () => {
    const path = ui.activePath ?? project.entry ?? project.files[0]?.path;
    const command = path ? stepFromLines(project, path, ui.cursor) : null;
    if (command && dispatch(command)) setCodebaseUi({ stepId: stepIdAt(project.steps.length), activePath: path });
  };
  const narrationRefused = step !== undefined && refusedNarration === step.id;
  const stepFile = step ? findFile(project, step.file) : undefined;

  return (
    <>
      <div className="k-fld">
        <label htmlFor="cp-title">Title</label>
        <TitleField id="cp-title" className="k-inp" value={project.title} spellCheck={false} onChange={(title) => dispatch({ type: "setTitle", title })} />
      </div>

      <div className="k-fld">
        <span className="k-fld-l cpe-steps-head">
          Steps · {project.steps.length}
          <button type="button" className="k-btn xs" disabled={project.files.length === 0} onClick={addStepFromLines}>
            + Step from lines
          </button>
        </span>
        <StepList
          steps={project.steps}
          pickedId={step?.id ?? null}
          onPick={(id, file) => setCodebaseUi({ stepId: id, activePath: file })}
          onMove={(from, to) => moveStep(project.steps[from].id, from, to)}
        />
        {step && stepFile ? (
          <div className="cpe-step">
            <span className="cpe-step-lab">Step {stepIndex + 1} of {project.steps.length}</span>
            <div className="cpe-step-row">
              <Select
                ariaLabel="File the step points at"
                mono
                value={step.file}
                options={project.files.map((file) => ({ value: file.path, label: file.path }))}
                onChange={(path) => {
                  if (dispatch({ type: "editStep", id: step.id, patch: { file: path } })) setCodebaseUi({ activePath: path });
                }}
              />
              <StepLines key={`${step.id}:${rangesLabel(step.ranges)}`} initial={rangesLabel(step.ranges).replaceAll("–", "-")} onCommit={(ranges) => dispatch({ type: "editStep", id: step.id, patch: { ranges } })} />
            </div>
            <textarea {...areaProps("text")}
              key={`${step.id}:${step.text}`}
              className={`k-inp${narrationRefused ? " bad" : ""}`}
              rows={4}
              aria-label="What the reader is told at this step"
              aria-invalid={narrationRefused}
              defaultValue={step.text}
              onChange={() => setRefusedNarration(null)}
              onKeyDown={(event) => event.stopPropagation()}
              onBlur={(event) => {
                if (event.target.value.trim() !== step.text) setRefusedNarration(dispatch({ type: "editStep", id: step.id, patch: { text: event.target.value } }) ? null : step.id);
              }}
            />
            <div className="cpe-step-row">
              <button type="button" className="k-btn xs ghost" aria-label="Move the step earlier" disabled={stepIndex === 0} onClick={() => moveStep(step.id, stepIndex, stepIndex - 1)}>↑</button>
              <button type="button" className="k-btn xs ghost" aria-label="Move the step later" disabled={stepIndex === project.steps.length - 1} onClick={() => moveStep(step.id, stepIndex, stepIndex + 1)}>↓</button>
              <span className="sp" />
              <button
                type="button"
                className="k-btn xs ghost danger"
                onClick={() => {
                  if (dispatch({ type: "removeStep", id: step.id })) setCodebaseUi({ stepId: null });
                }}
              >
                Remove step
              </button>
            </div>
          </div>
        ) : (
          <span className="k-help">Pick a step under the code, or select lines and add one. Each step points readers at lines and says what to look at.</span>
        )}
      </div>

      <div className="k-fld">
        <span className="k-fld-l">Run</span>
        <button
          type="button"
          role="switch"
          aria-checked={project.entry !== null}
          className="k-switch"
          disabled={runBlocker(project) !== null}
          onClick={() => dispatch({ type: "setEntry", path: project.entry === null ? suggestedEntry(project, ui.activePath) : null })}
        >
          <span className="k-track" />
          Readers can run it
        </button>
        {project.entry !== null && (
          <Select
            ariaLabel="Entry file"
            mono
            value={project.entry}
            options={project.files.filter(canRunFile).map((file) => ({ value: file.path, label: `entry · ${file.path}` }))}
            onChange={(path) => dispatch({ type: "setEntry", path })}
          />
        )}
        <span className="k-help">{runBlocker(project) ?? "Runs in a sandbox with no network. A reader's edits are never run, only what you published."}</span>
      </div>

      <div className="k-fld">
        <span className="k-fld-l">
          Files · {size(bytes)} of {MAX_BYTES / 1024} KB
        </span>
        <div className="cpe-meter" role="meter" aria-label="Space used" aria-valuemin={0} aria-valuemax={MAX_BYTES} aria-valuenow={bytes}>
          <u className={bytes > MAX_BYTES ? "over" : undefined} style={{ inlineSize: `${Math.min(100, (bytes / MAX_BYTES) * 100)}%` }} />
        </div>
        <ul className="cpe-files">
          {project.files.map((file) => (
            <li key={file.path}>
              <button type="button" className={file.path === ui.activePath ? "on" : undefined} onClick={() => setCodebaseUi({ activePath: file.path })}>
                <span className="fi" data-ext={iconKey(file.path)} aria-hidden="true" />
                <span className="t">{file.path}</span>
                <span className="n">{size(byteLength(file.code))}</span>
              </button>
            </li>
          ))}
        </ul>
        <span className="k-help">{project.files.length} of {MAX_FILES} files</span>
        <button type="button" className="k-btn xs ghost cpe-import" onClick={() => setCodebaseUi({ importing: true })}>Import a folder or zip…</button>
      </div>

      <div className="k-fld">
        <span className="k-fld-l">Checks</span>
        {checks.length === 0 ? (
          <span className="cpe-check ok">Every path, step and marker fits its file.</span>
        ) : (
          <ul className="cpe-checks">
            {checks.map((check, i) => (
              <li key={`${check.kind}:${i}`} className={check.severity}>
                {check.file ? (
                  <button type="button" className="cpe-checklink" data-tip={`Open ${check.file}${check.line ? `, line ${check.line}` : ""}`} onClick={() => setCodebaseUi({ activePath: check.file, ...(check.stepId ? { stepId: check.stepId } : {}) })}>
                    {check.message}
                  </button>
                ) : (
                  <span>{check.message}</span>
                )}
                {check.fix && (
                  <button type="button" className="k-btn xs" onClick={() => dispatch(check.fix!.command)}>
                    {check.fix.label}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {problem && <span className="k-help err">{problem}</span>}
      </div>
    </>
  );
}

/**
 * The lines a step points at, typed as `4-7,12`. Applied when the field is left or Enter is pressed, so a
 * half-written range never reaches the block; one that does not parse is marked until fixed.
 */
function StepLines({ initial, onCommit }: { initial: string; onCommit: (ranges: LineRange[]) => boolean }) {
  const [text, setText] = useState(initial);
  const [refused, setRefused] = useState(false);
  const ranges = text.trim() === "" ? [] : parseRanges(text);
  const bad = ranges === null || refused;
  const apply = () => {
    if (ranges && text.trim() !== initial) setRefused(!onCommit(ranges));
  };
  return (
    <input {...fieldProps("code")}
      className={`k-inp mono${bad ? " bad" : ""}`}
      aria-label="Lines the step points at"
      aria-invalid={bad}
      placeholder="whole file"
      value={text}
      onChange={(event) => {
        setText(event.target.value);
        setRefused(false);
      }}
      onBlur={apply}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Enter") apply();
      }}
    />
  );
}

/** The walkthrough in order: click picks a step, drag (or Alt+arrow on a row) reorders. */
function StepList({ steps, pickedId, onPick, onMove }: { steps: readonly CodeStep[]; pickedId: string | null; onPick: (id: string, file: string) => void; onMove: (from: number, to: number) => void }) {
  const [dragging, setDragging] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  if (steps.length === 0) return null;
  return (
    <ol className="cpe-steplist" aria-label="Walkthrough steps">
      {steps.map((s, i) => (
        <li
          key={s.id}
          className={`${s.id === pickedId ? "on " : ""}${over === i && dragging !== null && dragging !== i ? "over" : ""}`}
          draggable
          onDragStart={(event) => {
            setDragging(i);
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", String(i));
          }}
          onDragOver={(event) => {
            if (dragging === null) return;
            event.preventDefault();
            setOver(i);
          }}
          onDragLeave={() => setOver((was) => (was === i ? null : was))}
          onDrop={(event) => {
            event.preventDefault();
            if (dragging !== null && dragging !== i) onMove(dragging, i);
            setDragging(null);
            setOver(null);
          }}
          onDragEnd={() => {
            setDragging(null);
            setOver(null);
          }}
        >
          <button
            type="button"
            aria-pressed={s.id === pickedId}
            onClick={() => onPick(s.id, s.file)}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.altKey && event.key === "ArrowUp" && i > 0) {
                event.preventDefault();
                onMove(i, i - 1);
              } else if (event.altKey && event.key === "ArrowDown" && i < steps.length - 1) {
                event.preventDefault();
                onMove(i, i + 1);
              }
            }}
          >
            <i aria-hidden="true">⠿</i>
            <span className="n">{i + 1}</span>
            <span className="t">{s.text}</span>
            <small>
              {baseName(s.file)} {rangesLabel(s.ranges)}
            </small>
          </button>
        </li>
      ))}
    </ol>
  );
}
