"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import type { CodeProject } from "../../../lib/codeProject/model";
import { fileKind, treeRows, type TreeRow } from "../../../lib/codeProject/tree";

interface FileTreeProps {
  project: CodeProject;
  activePath: string | null;
  collapsed: ReadonlySet<string>;
  /** Empty folders held until a file lands in them. */
  folders: readonly string[];
  /** How many steps name each file, for the badge. */
  stepCounts: ReadonlyMap<string, number>;
  onOpen: (path: string) => void;
  onToggle: (path: string) => void;
  onRename: (path: string, to: string) => void;
  onDelete: (row: TreeRow) => void;
  onSetEntry: (path: string | null) => void;
  onAdd: (path: string) => void;
}

const icon = (d: string) => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

/**
 * The block's explorer. A path typed with slashes makes the folders; a folder is only its files, so it
 * has no entry of its own in the Markdown. Rows: Enter opens, F2 renames, Delete removes, arrows move.
 */
export function FileTree({ project, activePath, collapsed, folders, stepCounts, onOpen, onToggle, onRename, onDelete, onSetEntry, onAdd }: FileTreeProps) {
  const rows = treeRows(project, collapsed, folders);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  const move = (event: KeyboardEvent<HTMLElement>, row: TreeRow) => {
    event.stopPropagation();
    const items = [...(root.current?.querySelectorAll<HTMLElement>(".it") ?? [])];
    const at = items.indexOf(event.currentTarget);
    if (event.key === "ArrowDown") items[at + 1]?.focus();
    else if (event.key === "ArrowUp") items[at - 1]?.focus();
    else if (event.key === "F2") setRenaming(row.path);
    else if (event.key === "Delete" || event.key === "Backspace") onDelete(row);
    else return;
    event.preventDefault();
  };

  return (
    <div className="tree cpe-tree" ref={root} role="tree" aria-label="Project files">
      <div className="dir">{project.title || "project"}</div>
      {rows.map((row) =>
        renaming === row.path ? (
          <PathField
            key={row.path}
            level={row.level}
            initial={row.path}
            label={`New path for ${row.path}`}
            onDone={(to) => {
              setRenaming(null);
              if (to && to !== row.path) onRename(row.path, to);
            }}
          />
        ) : (
          <div key={row.path} className={`cpe-row${row.path === activePath ? " on" : ""}`}>
            <button
              type="button"
              role="treeitem"
              className={`it${row.kind === "dir" ? " dirit" : ""}${row.path === activePath ? " on" : ""}`}
              style={{ "--lv": row.level } as CSSProperties}
              aria-expanded={row.kind === "dir" ? !collapsed.has(row.path) : undefined}
              aria-selected={row.kind === "file" ? row.path === activePath : undefined}
              onClick={() => (row.kind === "dir" ? onToggle(row.path) : onOpen(row.path))}
              onDoubleClick={() => setRenaming(row.path)}
              onKeyDown={(event) => move(event, row)}
            >
              <span className="k">{row.kind === "dir" ? (collapsed.has(row.path) ? "▸" : "▾") : fileKind(row.path)}</span>
              <span className="t">{row.name}</span>
              {row.kind === "file" && (
                <span className="b">
                  {project.entry === row.path && <em data-tip="Entry file">▶ </em>}
                  {(stepCounts.get(row.path) ?? 0) > 0 && stepCounts.get(row.path)}
                </span>
              )}
            </button>
            <span className="acts">
              <button type="button" aria-label={`Rename ${row.path}`} onClick={() => setRenaming(row.path)}>
                {icon("M10.5 3.5l2 2L6 12l-3 1 1-3z")}
              </button>
              {row.kind === "file" && (
                <button
                  type="button"
                  aria-label={project.entry === row.path ? "Clear the entry file" : `Make ${row.path} the entry file`}
                  aria-pressed={project.entry === row.path}
                  onClick={() => onSetEntry(project.entry === row.path ? null : row.path)}
                >
                  {icon("M5 3.5v9l7-4.5z")}
                </button>
              )}
              <button type="button" aria-label={`Delete ${row.path}`} onClick={() => onDelete(row)}>
                {icon("M3.5 5h9M6.5 5V3.5h3V5M5 5l.5 8h5L11 5")}
              </button>
            </span>
          </div>
        ),
      )}
      {adding ? (
        <PathField
          level={0}
          initial=""
          label="Path of the new file"
          placeholder="src/util/mod.rs"
          onDone={(path) => {
            setAdding(false);
            if (path) onAdd(path);
          }}
        />
      ) : (
        <button type="button" className="cpe-add" onClick={() => setAdding(true)}>
          + File
        </button>
      )}
      {project.files.length === 0 && !adding && <p className="cpe-hint">Type a path such as <code>src/util/mod.rs</code> and the folders appear.</p>}
    </div>
  );
}

/** A one-line path input: Enter keeps it, Escape drops it, leaving the field keeps what was typed. */
function PathField({ level, initial, label, placeholder, onDone }: { level: number; initial: string; label: string; placeholder?: string; onDone: (path: string) => void }) {
  const finished = useRef(false);
  const finish = (value: string) => {
    if (finished.current) return;
    finished.current = true;
    onDone(value.trim());
  };
  return (
    <div className="cpe-row">
      <input
        className="cpe-path-in"
        style={{ "--lv": level } as CSSProperties}
        defaultValue={initial}
        aria-label={label}
        placeholder={placeholder}
        spellCheck={false}
        autoFocus
        onFocus={(event) => event.currentTarget.select()}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Enter") finish(event.currentTarget.value);
          else if (event.key === "Escape") finish("");
        }}
        onBlur={(event) => finish(event.currentTarget.value)}
      />
    </div>
  );
}
