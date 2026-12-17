"use client";

import { useEffect, useMemo, useState } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { useConfirm } from "../../ui/ConfirmDialog";
import { showUndoToast } from "../../../lib/toast";
import { stepsThatNameAny, type ProjectCommand } from "../../../lib/codeProject/commands";
import { CLOSED_UI, setCodebaseUi, useCodebaseUi } from "../../../lib/codeProject/editorUi";
import { baseName, fileLineCount, findFile, MAX_BYTES, MAX_FILES, projectBytes, type CodeProject } from "../../../lib/codeProject/model";
import { rangesLabel } from "../../../lib/codeProject/ranges";
import type { TreeRow } from "../../../lib/codeProject/tree";
import { CodeArea } from "./CodeArea";
import { FileTree } from "./FileTree";
import type { RunResult } from "./useCodebase";

interface CodebaseFormProps extends NodeViewProps {
  codebase: { project: CodeProject; run: (commands: ProjectCommand | readonly ProjectCommand[]) => RunResult };
}

/**
 * The in-place form of a code project (board "Authoring · the block in the editor"): a title, the
 * explorer, one file at a time in a code area, and the steps strip. Every change is a command applied to
 * the project and written back as the block's Markdown, so it is one undo step and the Markdown stays
 * the only copy. Step details, Checks and file sizes are in the Block tab.
 */
export function CodebaseForm({ codebase, editor, getPos, node }: CodebaseFormProps) {
  const { project, run } = codebase;
  const confirm = useConfirm();
  const ui = useCodebaseUi();
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [folders, setFolders] = useState<readonly string[]>([]);
  const [tabs, setTabs] = useState<readonly string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);

  const activePath = findFile(project, ui.activePath ?? "")?.path ?? project.entry ?? project.files[0]?.path ?? null;
  const file = activePath ? findFile(project, activePath) : undefined;
  const openTabs = useMemo(() => {
    const kept = tabs.filter((path) => findFile(project, path));
    return activePath && !kept.includes(activePath) ? [...kept, activePath] : kept;
  }, [tabs, project, activePath]);
  const step = project.steps.find((s) => s.id === ui.stepId);

  useEffect(() => () => setCodebaseUi(CLOSED_UI), []);

  const stepCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of project.steps) counts.set(s.file, (counts.get(s.file) ?? 0) + 1);
    return counts;
  }, [project.steps]);

  const dispatch = (commands: ProjectCommand | readonly ProjectCommand[]): boolean => {
    const result = run(commands);
    setProblem(result.ok ? null : result.error.message);
    return result.ok;
  };
  const undo = () => void editor.commands.undo();
  const redo = () => void editor.commands.redo();

  const open = (path: string) => {
    setTabs(openTabs.includes(path) ? openTabs : [...openTabs, path]);
    setCodebaseUi({ activePath: path });
  };
  const close = (path: string) => {
    const rest = openTabs.filter((p) => p !== path);
    setTabs(rest);
    if (path === activePath) setCodebaseUi({ activePath: rest[Math.max(0, openTabs.indexOf(path) - 1)] ?? null });
  };

  const addFile = (path: string) => {
    if (path.endsWith("/")) {
      setFolders([...folders, path.replace(/\/+$/, "")]);
      return;
    }
    if (dispatch({ type: "createFile", path })) open(path);
  };

  const deleteRow = async (row: TreeRow) => {
    const stepsLost = stepsThatNameAny(project, [row.path]);
    const files = row.kind === "dir" ? project.files.filter((f) => f.path.startsWith(`${row.path}/`)).length : 1;
    if (stepsLost > 0 || files > 1) {
      const what = row.kind === "dir" ? `${row.path} and its ${files} files` : row.path;
      const ok = await confirm({
        title: `Delete ${what}?`,
        body: stepsLost > 0 ? `${stepsLost} walkthrough step${stepsLost === 1 ? "" : "s"} point${stepsLost === 1 ? "s" : ""} at ${files === 1 ? "it" : "these files"} and will go too. You can undo with ${/Mac/.test(navigator.platform) ? "⌘Z" : "Ctrl+Z"}.` : "You can undo this.",
        confirmLabel: "Delete",
        danger: true,
      });
      if (!ok) return;
    }
    if (!dispatch({ type: "deleteEntries", paths: [row.path] })) return;
    if (row.kind === "dir") setFolders(folders.filter((f) => f !== row.path && !f.startsWith(`${row.path}/`)));
    showUndoToast(`Deleted ${baseName(row.path)}`, undo);
  };

  const addStep = () => {
    if (!file) return;
    const { fromLine, toLine } = ui.cursor;
    const lines = fileLineCount(file);
    const ranges = [[Math.min(fromLine, lines), Math.min(toLine, lines)] as const];
    if (dispatch({ type: "addStep", file: file.path, ranges, text: "Describe what happens here." })) {
      setCodebaseUi({ stepId: `s${project.steps.length + 1}` });
    }
  };

  const bytes = projectBytes(project);
  const entry = project.entry;
  const label = file ? `${file.path}, ${file.language || baseName(file.path)}` : "";

  return (
    <NodeViewWrapper className="nv-dir nv-codebase" data-drag-handle="">
      <div className="cpe cp" contentEditable={false} onKeyDown={(event) => event.stopPropagation()}>
        <span className="cpe-kind">Code project</span>
        <div className="cp-h">
          <input
            className="k-inp cpe-title"
            value={project.title}
            aria-label="Project title"
            placeholder="Project name"
            spellCheck={false}
            onChange={(event) => dispatch({ type: "setTitle", title: event.target.value })}
          />
          <span className="cpe-pill">{project.files.length} {project.files.length === 1 ? "file" : "files"}</span>
          {entry && <span className="cpe-pill run">▶ {entry}</span>}
          <span className="sp" />
          <button type="button" className="k-btn xs ghost" aria-label="Delete block" onClick={() => {
            const pos = getPos();
            if (typeof pos === "number") editor.chain().focus().deleteRange({ from: pos, to: pos + node.nodeSize }).run();
          }}>⌫</button>
        </div>
        <div className="cp-body">
          <div className="cp-tree">
            <FileTree
              project={project}
              activePath={activePath}
              collapsed={collapsed}
              folders={folders}
              stepCounts={stepCounts}
              onOpen={open}
              onToggle={(path) => setCollapsed((was) => { const next = new Set(was); if (!next.delete(path)) next.add(path); return next; })}
              onRename={(path, to) => {
                if (dispatch({ type: "renameEntry", path, to }) && ui.activePath === path) setCodebaseUi({ activePath: to });
              }}
              onDelete={(row) => void deleteRow(row)}
              onSetEntry={(path) => dispatch({ type: "setEntry", path })}
              onAdd={addFile}
            />
          </div>
          <div className="cp-main">
            <div className="cp-tabs" role="tablist" aria-label="Open files">
              {openTabs.map((path) => (
                <div key={path} className={`cp-tab${path === activePath ? " on" : ""}`}>
                  <button type="button" role="tab" aria-selected={path === activePath} onClick={() => open(path)}>{baseName(path)}</button>
                  <button type="button" className="x" aria-label={`Close ${path}`} onClick={() => close(path)}>×</button>
                </div>
              ))}
            </div>
            {file ? (
              <>
                <div className="cp-path"><span>{file.path.split("/").join(" › ")}</span></div>
                <CodeArea
                  key={file.path}
                  code={file.code}
                  label={label}
                  focusLine={step?.file === file.path ? step.ranges[0]?.[0] : undefined}
                  onChange={(text) => void dispatch({ type: "setFileText", path: file.path, text })}
                  onCursor={(cursor) => setCodebaseUi({ cursor })}
                  onUndo={undo}
                  onRedo={redo}
                />
              </>
            ) : (
              <div className="cp-empty">
                <b>No files yet</b>
                <span>Add a file in the list to start.</span>
              </div>
            )}
            <div className="cpe-steps" role="group" aria-label="Walkthrough steps">
              <span className="lab">Steps</span>
              {project.steps.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  className={`cpe-chip${s.id === ui.stepId ? " on" : ""}`}
                  aria-pressed={s.id === ui.stepId}
                  data-tip={`${s.file} ${rangesLabel(s.ranges)}`}
                  onClick={() => {
                    setCodebaseUi({ stepId: s.id, activePath: s.file });
                    open(s.file);
                  }}
                >
                  <i>{i + 1}</i> {s.text.length > 18 ? `${s.text.slice(0, 18)}…` : s.text}
                </button>
              ))}
              <button type="button" className="cpe-chip add" disabled={!file} onClick={addStep}>+ Step</button>
            </div>
          </div>
        </div>
        <div className="cpe-status" role="status">
          <span>{file ? (file.language || baseName(file.path).split(".").pop()) : "—"}</span>
          {file && <span>{fileLineCount(file)} lines</span>}
          <span className={bytes > MAX_BYTES * 0.9 ? "warn" : undefined}>{(bytes / 1024).toFixed(1)} of {MAX_BYTES / 1024} KB · {project.files.length} of {MAX_FILES} files</span>
          <span className="sp" />
          {problem && <span className="err">{problem}</span>}
          <span>Ln {ui.cursor.line}, Col {ui.cursor.col}</span>
        </div>
      </div>
    </NodeViewWrapper>
  );
}
