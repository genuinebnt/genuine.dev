"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { languageFor } from "../../../lib/codeProject/highlight";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { useConfirm } from "../../ui/ConfirmDialog";
import { showUndoToast } from "../../../lib/toast";
import { nextStepId, stepsThatNameAny, type ProjectCommand } from "../../../lib/codeProject/commands";
import { CLOSED_UI, setCodebaseUi, useCodebaseUi } from "../../../lib/codeProject/editorUi";
import { baseName, fileLineCount, findFile, folderOf, MAX_BYTES, MAX_FILES, pathProblem, projectBytes, type CodeProject } from "../../../lib/codeProject/model";
import { analyse, type Analysis } from "../../../lib/codeProject/importAnalyse";
import { sourceFromDrop, type ImportSource } from "../../../lib/codeProject/importRead";
import { buildZip, copyAllText, zipFileName } from "../../../lib/codeProject/zip";
import { rangesLabel, toggleLines } from "../../../lib/codeProject/ranges";
import type { PaletteAction } from "../../../lib/codeProject/palette";
import { runBlocker, suggestedEntry } from "../../../lib/codeProject/runnable";
import { stepFromLines, stepIdAt } from "../../../lib/codeProject/steps";
import type { TreeRow } from "../../../lib/codeProject/tree";
import { moveFrom } from "../../../lib/codeProject/popup";
import { clampTreeWidth, loadMemory, saveMemory } from "../../../lib/codeProject/memory";
import { CodeArea } from "./CodeArea";
import { FileTree } from "./FileTree";
import { ImportDialog } from "./ImportDialog";
import { CommandPalette } from "./CommandPalette";
import { ReplacePanel } from "./ReplacePanel";
import { StepsEditor } from "./StepsEditor";
import { TitleField } from "./TitleField";
import type { RunResult } from "./useCodebase";
import EmptyState from "../../ui/EmptyState";

interface CodebaseFormProps extends NodeViewProps {
  codebase: { project: CodeProject; run: (commands: ProjectCommand | readonly ProjectCommand[]) => RunResult };
}

/** The reader header's expand glyph (board CodebaseExpand), so the block reads the same before and after it is selected. */
function ExpandIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9.5 2.5h4v4M13.5 2.5 9 7M6.5 13.5h-4v-4M2.5 13.5 7 9" />
    </svg>
  );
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
  const [replacing, setReplacing] = useState(false);
  const [palette, setPalette] = useState(false);
  // On a narrow screen the popup shows one of Code, Files and Steps at a time.
  const [pane, setPane] = useState<"code" | "files" | "steps">("code");
  // A folder or zip dropped on the explorer, already read, for the dialog to open at its review.
  const [dropped, setDropped] = useState<{ source: ImportSource; analysis: Analysis } | null>(null);

  const activePath = findFile(project, ui.activePath ?? "")?.path ?? project.entry ?? project.files[0]?.path ?? null;
  const file = activePath ? findFile(project, activePath) : undefined;
  const openTabs = useMemo(() => {
    const kept = tabs.filter((path) => findFile(project, path));
    return activePath && !kept.includes(activePath) ? [...kept, activePath] : kept;
  }, [tabs, project, activePath]);
  const step = project.steps.find((s) => s.id === ui.stepId);

  useEffect(() => () => setCodebaseUi(CLOSED_UI), []);

  // A file that is new, or whose text differs from what this editor opened with, wears the amber dot on its tab.
  const [opened] = useState(() => new Map(project.files.map((f) => [f.path, f.code])));
  const isDirty = (path: string) => {
    const now = findFile(project, path);
    return now !== undefined && opened.get(path) !== now.code;
  };

  // The popup's explorer edge: drag or arrow keys; the width is remembered for this browser, not in the post.
  const treeStorage = typeof window === "undefined" ? null : window.localStorage;
  const [treeWidth, setTreeWidth] = useState<number | null>(() => loadMemory(treeStorage, "editor", "popup").treeWidth ?? null);
  const gripFrom = useRef<{ x: number; width: number } | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const sizeTree = (width: number) => setTreeWidth(clampTreeWidth(width, bodyRef.current?.clientWidth ?? 1000));
  const keepTreeWidth = (width: number) => saveMemory(treeStorage, "editor", "popup", { treeWidth: Math.round(width) });

  // The popup is the same block drawn over the page, so the page keeps the block's room: `slot` is held at the block's height while it is inline.
  const expanded = ui.expanded;
  const slotRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const slot = slotRef.current;
    const frame = frameRef.current;
    if (!slot || !frame || expanded) return;
    const keepHeight = new ResizeObserver(() => { slot.style.minBlockSize = `${frame.offsetHeight}px`; });
    keepHeight.observe(frame);
    return () => keepHeight.disconnect();
  }, [expanded]);
  // Where the popup was when it was told to close, so the block can shrink back from there.
  const closingFrom = useRef<DOMRect | null>(null);
  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    if (expanded && slotRef.current) void moveFrom(frame, slotRef.current.getBoundingClientRect());
    else if (closingFrom.current) void moveFrom(frame, closingFrom.current);
    closingFrom.current = null;
  }, [expanded]);
  const setExpanded = (on: boolean) => {
    if (!on && frameRef.current) closingFrom.current = frameRef.current.getBoundingClientRect();
    setPane("code");
    setCodebaseUi({ expanded: on });
  };
  // Escape collapses the popup from wherever the keyboard is (the editor beneath keeps focus), after the layers inside it: a menu, the palette, Replace, the import dialog.
  useEffect(() => {
    if (!expanded) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || palette || replacing || ui.importing || document.querySelector(".k-menu, .ed-dialog")) return;
      event.preventDefault();
      event.stopPropagation();
      setExpanded(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [expanded, palette, replacing, ui.importing]);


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

  /** Opens the folders a path sits in, so the file being worked on is never hidden in the explorer. */
  const reveal = (path: string) => {
    const ancestors: string[] = [];
    for (let dir = folderOf(path); dir !== ""; dir = folderOf(dir)) ancestors.push(dir);
    if (ancestors.some((dir) => collapsed.has(dir))) setCollapsed((was) => new Set([...was].filter((dir) => !ancestors.includes(dir))));
  };

  const open = (path: string) => {
    setTabs(openTabs.includes(path) ? openTabs : [...openTabs, path]);
    setCodebaseUi({ activePath: path });
    setPane("code");
    reveal(path);
  };

  /** A path after `path` was renamed to `to`: the entry itself or anything inside it. */
  const follow = (was: string, path: string, to: string) => (was === path ? to : was.startsWith(`${path}/`) ? `${to}${was.slice(path.length)}` : was);

  const rename = (path: string, to: string): boolean => {
    if (!project.files.some((f) => f.path === path || f.path.startsWith(`${path}/`))) {
      // An empty folder is only the explorer's: it has no file to move.
      const problem = pathProblem(to) ?? (folders.includes(to) ? `${to} is already there` : null);
      setProblem(problem && `The path ${to} ${problem}`);
      if (!problem) setFolders(folders.map((f) => follow(f, path, to)));
      return !problem;
    }
    if (!dispatch({ type: "renameEntry", path, to })) return false;
    setTabs(openTabs.map((t) => follow(t, path, to)));
    if (activePath) {
      setCodebaseUi({ activePath: follow(activePath, path, to) });
      reveal(follow(activePath, path, to));
    }
    setFolders(folders.map((f) => follow(f, path, to)));
    return true;
  };
  const startImport = (initial: { source: ImportSource; analysis: Analysis } | null) => {
    setDropped(initial);
    setCodebaseUi({ importing: true });
  };
  const dropOnTree = (data: DataTransfer) => {
    void sourceFromDrop(data)
      .then(async (source) => {
        if (!source || source.files.length === 0) return setProblem("Nothing to read in that drop. Drop a folder, a .zip or a .code-workspace.");
        startImport({ source, analysis: await analyse(source, null) });
      })
      .catch((e: unknown) => setProblem(e instanceof Error ? e.message : "That could not be read."));
  };

  /** Moves a file or folder into a folder (drag in the explorer, "Move to…" in the palette); tabs and the open file follow. */
  const moveInto = (path: string, toFolder: string): boolean => {
    if (!dispatch({ type: "moveEntries", paths: [path], toFolder })) return false;
    const to = toFolder === "" ? baseName(path) : `${toFolder}/${baseName(path)}`;
    setTabs(openTabs.map((t) => follow(t, path, to)));
    if (activePath) {
      setCodebaseUi({ activePath: follow(activePath, path, to) });
      reveal(follow(activePath, path, to));
    }
    setFolders(folders.map((f) => follow(f, path, to)));
    return true;
  };
  const close = (path: string) => {
    const rest = openTabs.filter((p) => p !== path);
    setTabs(rest);
    if (path === activePath) setCodebaseUi({ activePath: rest[Math.max(0, openTabs.indexOf(path) - 1)] ?? null });
  };

  const addFile = (path: string): string | null => {
    if (path.endsWith("/")) {
      const folder = path.replace(/\/+$/, "");
      const problem = pathProblem(folder);
      setProblem(problem && `The path ${folder} ${problem}`);
      if (problem) return null;
      setFolders(folders.includes(folder) ? folders : [...folders, folder]);
      reveal(`${folder}/x`);
      return folder;
    }
    if (!dispatch({ type: "createFile", path })) return null;
    open(path);
    return path;
  };

  const deleteRow = async (row: TreeRow): Promise<boolean> => {
    if (row.kind === "dir" && !project.files.some((f) => f.path.startsWith(`${row.path}/`))) {
      // A folder with no files is only the explorer's; there is nothing in the document to remove.
      setFolders(folders.filter((f) => f !== row.path && !f.startsWith(`${row.path}/`)));
      return true;
    }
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
      if (!ok) return false;
    }
    if (!dispatch({ type: "deleteEntries", paths: [row.path] })) return false;
    if (row.kind === "dir") setFolders(folders.filter((f) => f !== row.path && !f.startsWith(`${row.path}/`)));
    showUndoToast(`Deleted ${baseName(row.path)}`, undo);
    return true;
  };

  const addStep = () => {
    const command = file ? stepFromLines(project, file.path, ui.cursor) : null;
    if (command && dispatch(command)) setCodebaseUi({ stepId: stepIdAt(project.steps.length) });
  };

  const download = () => {
    // The page keeps each file without its final newline; a file on disk should end with one.
    const zip = buildZip(zipFileName(project.title).replace(/\.zip$/, ""), project.files.map((f) => ({ path: f.path, content: `${f.code}\n` })));
    const url = URL.createObjectURL(new Blob([zip as BlobPart], { type: "application/zip" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = zipFileName(project.title);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const runPalette = (action: Exclude<PaletteAction, { kind: "prompt" }>) => {
    switch (action.kind) {
      case "openFile":
        open(action.path);
        break;
      case "goToStep": {
        const target = project.steps.find((s) => s.id === action.id);
        if (target) {
          setCodebaseUi({ stepId: target.id });
          open(target.file);
        }
        break;
      }
      case "stepFromLines":
        addStep();
        break;
      case "command":
        dispatch(action.command);
        break;
      case "replace":
        setReplacing(true);
        break;
      case "import":
        startImport(null);
        break;
      case "download":
        download();
        break;
      case "copyAll":
        void navigator.clipboard.writeText(copyAllText(project.files.map((f) => ({ path: f.path, content: f.code })))).then(() => showUndoToast("Copied all files", undo), () => setProblem("Could not copy"));
        break;
    }
  };

  /** The block's own Ctrl/⌘+Shift keys; says whether `key` was one of them. */
  const chord = (key: string): boolean => {
    if (key === "h") setReplacing(true);
    else if (key === "p") setPalette(true);
    else if (key === "s" && file) addStep();
    else if (key === "e") setExpanded(!expanded);
    else return false;
    return true;
  };

  const chipsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const strip = chipsRef.current;
    const chip = strip?.querySelector<HTMLElement>(".cpe-chip.on");
    // Scrolls the strip itself: scrollIntoView would also move the page.
    if (strip && chip) strip.scrollLeft = Math.max(0, chip.offsetLeft - strip.clientWidth / 3);
  }, [ui.stepId]);

  const bytes = projectBytes(project);
  const entry = project.entry;
  const label = file ? `${file.path}, ${file.language || baseName(file.path)}` : "";

  return (
    <NodeViewWrapper className="nv-dir nv-codebase" data-drag-handle="">
      <div className="cpe-slot" ref={slotRef}>
        <div
          ref={frameRef}
          className={`cpe cp${replacing ? " finding" : ""}${expanded ? " expanded" : ""}`}
          data-pane={expanded ? pane : undefined}
          contentEditable={false}
          role={expanded ? "dialog" : undefined}
          aria-modal={expanded || undefined}
          aria-label={expanded ? `${project.title || "Code project"}, project editor` : undefined}
          onKeyDown={(event) => {
            // The import dialog is a portal: React bubbles its keys here, and stopping them would keep Escape from reaching the dialog's own listener.
            if (!event.currentTarget.contains(event.target as Node)) return;
            // The editor beneath must not act on keys typed here; undo and redo, which it would, are still its own.
            event.stopPropagation();
            const mod = event.metaKey || event.ctrlKey;
            const key = event.key.toLowerCase();
            if (mod && event.shiftKey && chord(key)) {
              event.preventDefault();
              return;
            }
            if (!mod || (key !== "z" && key !== "y")) return;
            if (event.target instanceof HTMLInputElement && event.target.classList.contains("cpe-path-in")) return;
            event.preventDefault();
            if (key === "y" || event.shiftKey) redo();
            else undo();
          }}
        >
          <div className="cp-h">
            <TitleField
              className="k-inp cpe-title"
              value={project.title}
              aria-label="Project title"
              placeholder="Project name"
              spellCheck={false}
              onChange={(title) => dispatch({ type: "setTitle", title })}
            />
            <span className="cpe-pill">{project.files.length} {project.files.length === 1 ? "file" : "files"}</span>
            {entry && <span className="cpe-pill run">▶ {entry}</span>}
            <span className="sp" />
            <button
              type="button"
              role="switch"
              aria-checked={entry !== null}
              className="k-switch"
              disabled={runBlocker(project) !== null}
              data-tip={runBlocker(project) ?? undefined}
              onClick={() => dispatch({ type: "setEntry", path: entry === null ? suggestedEntry(project, activePath) : null })}
            >
              <span className="k-track" />
              Readers can run it
            </button>
            <span className="cpe-acts">
              {expanded && (
                <span className="cp-grp" role="group" aria-label="Tools">
                  <button type="button" className="k-btn xs ghost" aria-label="Command palette" aria-pressed={palette} data-tip={`Commands (${/Mac/.test(navigator.platform) ? "⌘⇧P" : "Ctrl+Shift+P"})`} onClick={() => setPalette(!palette)}>Commands</button>
                  <button type="button" className="k-btn xs ghost" aria-label="Find and replace" aria-pressed={replacing} data-tip={`Find and replace (${/Mac/.test(navigator.platform) ? "⌘⇧H" : "Ctrl+Shift+H"})`} onClick={() => setReplacing(!replacing)}>Replace</button>
                </span>
              )}
              <span className="cp-grp" role="group" aria-label="Size">
              <button
                type="button"
                className={expanded ? "k-btn xs ghost" : "cp-x"}
                aria-label={expanded ? "Collapse project editor" : "Expand project editor"}
                aria-pressed={expanded}
                data-tip={`${expanded ? "Collapse" : "Expand"} (${/Mac/.test(navigator.platform) ? "⌘⇧E" : "Ctrl+Shift+E"})`}
                onClick={() => setExpanded(!expanded)}
              >
                {expanded ? <><span className="wide">Collapse</span><span className="narrow">Done</span></> : <ExpandIcon />}
              </button>
              <button type="button" className="cp-x" aria-label="Delete block" data-tip="Delete block" onClick={() => {
                const pos = getPos();
                if (typeof pos === "number") editor.chain().focus().deleteRange({ from: pos, to: pos + node.nodeSize }).run();
              }}>⌫</button>
              </span>
            </span>
          </div>
          {expanded && (
            <div className="cp-pseg" role="tablist" aria-label="Project view">
              {(["code", "files", "steps"] as const).map((name) => (
                <button key={name} type="button" role="tab" aria-selected={pane === name} onClick={() => setPane(name)}>{name === "code" ? "Code" : name === "files" ? "Files" : "Steps"}</button>
              ))}
            </div>
          )}
          <div className="cp-body" ref={bodyRef} style={expanded && treeWidth !== null ? ({ "--tw": `${treeWidth}px` } as CSSProperties) : undefined}>
            {expanded && (
              <div
                className="cp-grip"
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize file list"
                tabIndex={0}
                onPointerDown={(event) => {
                  const tree = event.currentTarget.parentElement?.querySelector(".cp-tree");
                  if (!tree) return;
                  gripFrom.current = { x: event.clientX, width: tree.getBoundingClientRect().width };
                  bodyRef.current?.classList.add("sizing");
                  event.currentTarget.setPointerCapture(event.pointerId);
                  event.preventDefault();
                }}
                onPointerMove={(event) => {
                  if (gripFrom.current) sizeTree(gripFrom.current.width + event.clientX - gripFrom.current.x);
                }}
                onPointerUp={(event) => {
                  if (!gripFrom.current) return;
                  gripFrom.current = null;
                  bodyRef.current?.classList.remove("sizing");
                  keepTreeWidth(event.currentTarget.parentElement?.querySelector(".cp-tree")?.getBoundingClientRect().width ?? treeWidth ?? 230);
                }}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                  event.preventDefault();
                  const width = (event.currentTarget.parentElement?.querySelector(".cp-tree")?.getBoundingClientRect().width ?? 230) + (event.key === "ArrowRight" ? 16 : -16);
                  sizeTree(width);
                  keepTreeWidth(width);
                }}
              />
            )}
            {replacing && (
              <ReplacePanel
                project={project}
                onClose={() => setReplacing(false)}
                onOpenFile={open}
                onApply={(commands, count, files) => {
                  if (!dispatch(commands)) return false;
                  showUndoToast(`Replaced ${count} ${count === 1 ? "hit" : "hits"} in ${files} ${files === 1 ? "file" : "files"}`, undo);
                  return true;
                }}
              />
            )}
            <div className="cp-tree">
              <FileTree
                project={project}
                activePath={activePath}
                collapsed={collapsed}
                folders={folders}
                stepCounts={stepCounts}
                onOpen={open}
                onToggle={(path) => setCollapsed((was) => { const next = new Set(was); if (!next.delete(path)) next.add(path); return next; })}
                onRename={rename}
                onDelete={deleteRow}
                onSetEntry={(path) => dispatch({ type: "setEntry", path })}
                onMove={moveInto}
                onImport={() => startImport(null)}
                onDropFiles={dropOnTree}
                onAdd={addFile}
              />
            </div>
            <div className="cp-main">
              <div className="cp-tabs" role="tablist" aria-label="Open files">
                {openTabs.map((path) => (
                  <div key={path} className={`cp-tab${path === activePath ? " on" : ""}${isDirty(path) ? " dirty" : ""}`}>
                    <button type="button" role="tab" aria-selected={path === activePath} data-tip={path} onClick={() => open(path)}>{baseName(path)}</button>
                    <button type="button" className="x" aria-label={`Close ${path}`} data-tip="Close" onClick={() => close(path)}>×</button>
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
                    onChange={(text) => dispatch({ type: "setFileText", path: file.path, text })}
                    onCursor={(cursor) => setCodebaseUi({ cursor })}
                    onUndo={undo}
                    onRedo={redo}
                    onChord={chord}
                    onStepFromLines={addStep}
                    assist={() => editor.storage.bridge.codeAssist}
                    onExplain={(code, language) => editor.storage.bridge.explainCode(code, language)}
                    onHighlight={(from, to) => dispatch({ type: "setFileMarkers", path: file.path, markers: { highlight: toggleLines(file.highlight, from, to) } })}
                    language={languageFor(file.path, file.language)}
                    marks={{ highlight: file.highlight, ins: file.ins, del: file.del, lit: step?.file === file.path ? step.ranges : [] }}
                  />
                </>
              ) : (
                <EmptyState className="cp-empty" title="No files yet" text="Add a file in the list to start." />
              )}
              <div className="cpe-steps" role="group" aria-label="Walkthrough steps">
                <span className="lab">Steps</span>
                <div className="cpe-chips" ref={chipsRef}>
                  {project.steps.map((s, i) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`cpe-chip${s.id === ui.stepId ? " on" : ""}`}
                      aria-pressed={s.id === ui.stepId}
                      aria-label={`Step ${i + 1}: ${s.text}`}
                      data-tip={`${s.file} ${rangesLabel(s.ranges)}`}
                      onClick={() => {
                        setCodebaseUi({ stepId: s.id, activePath: s.file });
                        open(s.file);
                      }}
                    >
                      <i>{i + 1}</i>
                      <span>{s.text}</span>
                    </button>
                  ))}
                </div>
                <button type="button" className="cpe-chip add" disabled={!file} onClick={addStep}>+ Step</button>
              </div>
            </div>
          </div>
          {expanded && (
            <aside className="cpe-side" aria-label="Walkthrough steps and checks">
              <StepsEditor project={project} dispatch={dispatch} />
            </aside>
          )}
          {ui.importing && (
            <ImportDialog
              project={project}
              initial={dropped}
              onClose={() => { setDropped(null); setCodebaseUi({ importing: false }); }}
              onImport={(commands, notes) => {
                if (!dispatch(commands)) return false;
                const added = commands[0].type === "importFiles" ? commands[0].files.length : 0;
                showUndoToast(`Imported ${added} file${added === 1 ? "" : "s"}${notes.length > 0 ? `. ${notes.join(". ")}` : ""}`, undo);
                const first = commands[0].type === "importFiles" ? commands[0].files[0]?.path : undefined;
                if (first) open(first);
                return true;
              }}
            />
          )}
          {palette && (
            <CommandPalette
              project={project}
              activePath={activePath}
              onClose={() => setPalette(false)}
              onAction={runPalette}
              onCommand={(command) => {
                if (command.type === "renameEntry") return rename(command.path, command.to);
                if (command.type === "moveEntries") return moveInto(command.paths[0], command.toFolder);
                if (!dispatch(command)) return false;
                if (command.type === "createFile") open(command.path);
                return true;
              }}
            />
          )}
          <div className="cpe-status" role="status">
            <span>{file ? (file.language || baseName(file.path).split(".").pop()) : "—"}</span>
            {file && <span>{fileLineCount(file)} lines</span>}
            <span className={bytes > MAX_BYTES * 0.9 ? "warn" : undefined}>{(bytes / 1024).toFixed(1)} of {MAX_BYTES / 1024} KB · {project.files.length} of {MAX_FILES} files</span>
            <span className="sp" />
            {problem && <span className="err">{problem}</span>}
            <span>Ln {ui.cursor.line}, Col {ui.cursor.col}</span>
          </div>
        </div>
      </div>
    </NodeViewWrapper>
  );
}
