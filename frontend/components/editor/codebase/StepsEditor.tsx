"use client";

import { areaProps, fieldProps } from "@/lib/fieldKinds";
import { useMemo, useState, type CSSProperties } from "react";
import { Select } from "@/components/ui/Select";
import { setCodebaseUi, useCodebaseUi } from "../../../lib/codeProject/editorUi";
import type { ProjectCommand } from "../../../lib/codeProject/commands";
import { baseName, findFile, MAX_BYTES, MAX_FILES, projectBytes, STEP_COLORS, type CodeProject, type CodeStep } from "../../../lib/codeProject/model";
import { checkProject } from "../../../lib/codeProject/problems";
import { canRunFile, runBlocker } from "../../../lib/codeProject/runnable";
import { repoPathProblem, repoProblem } from "../../../lib/codeProject/github";
import { parseRanges, rangesLabel, type LineRange } from "../../../lib/codeProject/ranges";
import { indexAfterMove, stepFromLines, stepIdAt } from "../../../lib/codeProject/steps";

const size = (bytes: number): string => (bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`);

/**
 * The right panel of the project editor popup (board CodebaseExpand §3): the walkthrough as a list with the picked
 * step's card (file, lines, narration, order), the entry file, how much of the limits the files use, and Checks with
 * their Fix. It edits through the commands the block's form uses, so both are one document and one undo history.
 */
export function StepsEditor({ project, dispatch }: { project: CodeProject; dispatch: (commands: ProjectCommand | readonly ProjectCommand[]) => boolean }) {
  const ui = useCodebaseUi();
  const [refusedNarration, setRefusedNarration] = useState<string | null>(null);
  const checks = useMemo(() => checkProject(project), [project]);

  const step = project.steps.find((s) => s.id === ui.stepId);
  const stepIndex = step ? project.steps.indexOf(step) : -1;
  const bytes = projectBytes(project);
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
  const selected: LineRange | null = step && ui.activePath === step.file && ui.cursor.toLine >= ui.cursor.fromLine ? [ui.cursor.fromLine, ui.cursor.toLine] : null;

  return (
    <>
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
            <StepColour
              value={step.color ?? null}
              cycle={(stepIndex % STEP_COLORS) + 1}
              onPick={(color) => dispatch({ type: "editStep", id: step.id, patch: { color } })}
            />
            <div className="cpe-step-row">
              <button
                type="button"
                className="k-btn xs ghost"
                disabled={selected === null}
                data-tip={selected ? undefined : "Select lines in the code first"}
                onClick={() => selected && dispatch({ type: "editStep", id: step.id, patch: { ranges: [selected] } })}
              >
                Use selected lines
              </button>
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

      <RepoFields repo={project.repo ?? ""} path={project.repoPath ?? ""} onCommit={(repo, path) => dispatch({ type: "setRepo", repo, path })} />

      <div className="k-fld">
        <span className="k-fld-l">
          Files · {size(bytes)} of {MAX_BYTES / 1024} KB
        </span>
        <div className="cpe-meter" role="meter" aria-label="Space used" aria-valuemin={0} aria-valuemax={MAX_BYTES} aria-valuenow={bytes}>
          <u className={bytes > MAX_BYTES ? "over" : undefined} style={{ inlineSize: `${Math.min(100, (bytes / MAX_BYTES) * 100)}%` }} />
        </div>
        <span className="k-help">{project.files.length} of {MAX_FILES} files</span>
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

/** Optional "Open in GitHub" link: the repository and the folder inside it that the project's files sit in. */
function RepoFields({ repo, path, onCommit }: { repo: string; path: string; onCommit: (repo: string, path: string) => boolean }) {
  const [repoText, setRepoText] = useState(repo);
  const [pathText, setPathText] = useState(path);
  const [refused, setRefused] = useState(false);
  const repoBad = repoText.trim() !== "" && repoProblem(repoText.trim()) !== null;
  const pathBad = pathText.trim() !== "" && repoPathProblem(pathText.trim().replace(/\/+$/, "")) !== null;
  const apply = () => {
    if (repoBad || pathBad || (repoText.trim() === repo && pathText.trim() === path)) return;
    setRefused(!onCommit(repoText, pathText));
  };
  const keys = (event: React.KeyboardEvent) => {
    event.stopPropagation();
    if (event.key === "Enter") apply();
  };
  return (
    <div className="k-fld">
      <span className="k-fld-l">GitHub</span>
      <input {...fieldProps("code")} className={`k-inp mono${repoBad || refused ? " bad" : ""}`} aria-label="GitHub repository" aria-invalid={repoBad} placeholder="owner/name" value={repoText} onChange={(event) => { setRepoText(event.target.value); setRefused(false); }} onBlur={apply} onKeyDown={keys} />
      {repoText.trim() !== "" && (
        <input {...fieldProps("code")} className={`k-inp mono${pathBad || refused ? " bad" : ""}`} aria-label="Folder in the repository" aria-invalid={pathBad} placeholder="folder in the repo, e.g. src/demo" value={pathText} onChange={(event) => { setPathText(event.target.value); setRefused(false); }} onBlur={apply} onKeyDown={keys} />
      )}
      <span className="k-help">{repoBad ? "The repository must look like owner/name." : pathBad ? "The folder must be a relative path such as src/demo." : "Adds an Open in GitHub button and links each file. Leave empty for none."}</span>
    </div>
  );
}

/** The colour the reader draws this step in: ten swatches, or "Auto" for the next one of the cycle. */
function StepColour({ value, cycle, onPick }: { value: number | null; cycle: number; onPick: (color: number | null) => boolean }) {
  return (
    <div className="cpe-step-row cpe-sw" role="radiogroup" aria-label="Step colour">
      {Array.from({ length: STEP_COLORS }, (_, i) => i + 1).map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={(value ?? cycle) === n}
          aria-label={`Colour ${n}${value === null && cycle === n ? ", the automatic one" : ""}`}
          className={`cpe-dot${value === null && cycle === n ? " auto" : ""}`}
          style={{ "--dot": `var(--step-${n})` } as CSSProperties}
          onClick={() => onPick(n)}
        />
      ))}
      <button type="button" className="k-btn xs ghost" disabled={value === null} onClick={() => onPick(null)}>
        Auto
      </button>
    </div>
  );
}
