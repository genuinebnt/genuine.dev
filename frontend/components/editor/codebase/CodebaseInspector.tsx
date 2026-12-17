"use client";

import { useMemo, useState } from "react";
import { Select } from "@/components/ui/Select";
import { setCodebaseUi, useCodebaseUi } from "../../../lib/codeProject/editorUi";
import { byteLength, findFile, MAX_BYTES, MAX_FILES, projectBytes } from "../../../lib/codeProject/model";
import { checkProject } from "../../../lib/codeProject/problems";
import { parseRanges, rangesLabel, type LineRange } from "../../../lib/codeProject/ranges";
import { fileKind } from "../../../lib/codeProject/tree";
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
  const narrationRefused = step !== undefined && refusedNarration === step.id;
  const stepFile = step ? findFile(project, step.file) : undefined;

  return (
    <>
      <div className="k-fld">
        <label htmlFor="cp-title">Title</label>
        <TitleField id="cp-title" className="k-inp" value={project.title} spellCheck={false} onChange={(title) => dispatch({ type: "setTitle", title })} />
      </div>

      <div className="k-fld">
        <span className="k-fld-l">{step ? `Step ${stepIndex + 1} of ${project.steps.length}` : `Steps · ${project.steps.length}`}</span>
        {step && stepFile ? (
          <div className="cpe-step">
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
            <textarea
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
              <button type="button" className="k-btn xs ghost" aria-label="Move the step earlier" disabled={stepIndex === 0} onClick={() => dispatch({ type: "moveStep", id: step.id, index: stepIndex - 1 })}>↑</button>
              <button type="button" className="k-btn xs ghost" aria-label="Move the step later" disabled={stepIndex === project.steps.length - 1} onClick={() => dispatch({ type: "moveStep", id: step.id, index: stepIndex + 1 })}>↓</button>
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
                <span className="k">{fileKind(file.path)}</span>
                <span className="t">{file.path}</span>
                <span className="n">{size(byteLength(file.code))}</span>
              </button>
            </li>
          ))}
        </ul>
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
                <span>{check.message}</span>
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
    <input
      className={`k-inp mono${bad ? " bad" : ""}`}
      aria-label="Lines the step points at"
      aria-invalid={bad}
      placeholder="whole file"
      value={text}
      spellCheck={false}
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
