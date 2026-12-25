"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { Typeahead } from "@/components/ui/Typeahead";
import { MenuDivider, MenuRow } from "@/components/ui/MenuRow";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type KeyboardEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { visibleForFilter } from "../../../lib/codeProject/filter";
import { folderOf, type CodeProject } from "../../../lib/codeProject/model";
import { canDropInto, iconKey, treeRows, type TreeRow } from "../../../lib/codeProject/tree";
import { onOutsidePress } from "../../../lib/outsidePress";
import LineIcon from "@/components/ui/LineIcon";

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
  /** Each handler says whether it took effect, so the explorer knows where to put the focus. */
  onRename: (path: string, to: string) => boolean;
  onDelete: (row: TreeRow) => Promise<boolean>;
  onSetEntry: (path: string | null) => void;
  /** Moves a file or folder into a folder (`""` is the top); says whether it took effect. */
  onMove: (path: string, toFolder: string) => boolean;
  /** The writer asked to import a folder or zip, by the button. */
  onImport: () => void;
  /** Something from outside the page (a folder, a zip) was dropped on the list. */
  onDropFiles: (data: DataTransfer) => void;
  /** Returns the path of the row the new entry shows as, or `null` when it was refused. */
  onAdd: (path: string) => string | null;
}

/** The New file button is not a row, but focus returns to it like one. */
const ADD = "+file";

/** A project with this many files gets a filter field above the explorer (the reader's number). */
const FILTER_FROM_FILES = 6;

interface MenuAt {
  readonly row: TreeRow;
  readonly x: number;
  readonly y: number;
}

/** What the writer is typing a new path for: a file or a folder, starting from `initial` (a folder's path, from the menu). */
interface Adding {
  readonly kind: "file" | "folder";
  readonly initial: string;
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
export function FileTree({ project, activePath, collapsed, folders, stepCounts, onOpen, onToggle, onRename, onDelete, onSetEntry, onMove, onImport, onDropFiles, onAdd }: FileTreeProps) {
  const [query, setQuery] = useState("");
  const fileSuggestions = useMemo(() => project.files.map((file) => ({ value: file.path })), [project.files]);
  const shown = visibleForFilter(project.files.map((f) => f.path), query);
  // While a filter is typed, folders are as open as the matches need, whatever was folded.
  const allRows = treeRows(project, shown ? new Set<string>() : collapsed, folders);
  const rows = shown ? allRows.filter((row) => shown.has(row.kind === "dir" ? `${row.path}/` : row.path)) : allRows;
  const [renaming, setRenaming] = useState<string | null>(null);
  const [adding, setAdding] = useState<Adding | null>(null);
  const [menu, setMenu] = useState<MenuAt | null>(null);
  // Dragging a row onto a folder moves it there; `over` is the folder it would land in ("" for the top).
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const filterRef = useRef<HTMLInputElement>(null);
  // One row is in the Tab order (the last one used, else the open file); arrows move between rows.
  const [stop, setStop] = useState<string | null>(null);
  // The row to put focus on once it exists: a renamed or new row appears only when the document catches up.
  const [wanted, setWanted] = useState<string | null>(null);

  useEffect(() => {
    if (wanted === null) return;
    const target = [...(root.current?.querySelectorAll<HTMLElement>("[data-path]") ?? [])].find((el) => el.dataset.path === wanted);
    if (!target) return;
    target.focus();
    setWanted(null);
  }, [wanted, rows]);

  const tabStop = rows.some((row) => row.path === stop) ? stop : rows.some((row) => row.path === activePath) ? activePath : (rows[0]?.path ?? null);

  const focusRow = (path: string | undefined) => {
    if (path !== undefined) setWanted(path);
  };

  const remove = async (row: TreeRow) => {
    const at = rows.findIndex((r) => r.path === row.path);
    // The next row that is not inside the folder being removed, else the one before.
    const survivor = rows.slice(at + 1).find((r) => !r.path.startsWith(`${row.path}/`)) ?? rows[at - 1];
    if (await onDelete(row)) setWanted(survivor?.path ?? ADD);
  };

  const dropTarget = (row: TreeRow) => (row.kind === "dir" ? row.path : folderOf(row.path));
  const dropOn = (target: string) => ({
    onDragOver: (event: DragEvent<HTMLElement>) => {
      if (dragged === null || !canDropInto(dragged, target)) return;
      event.preventDefault();
      setOver(target);
    },
    onDrop: (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      event.stopPropagation();
      if (dragged !== null && canDropInto(dragged, target)) onMove(dragged, target);
      setDragged(null);
      setOver(null);
    },
  });

  const move = (event: KeyboardEvent<HTMLElement>, row: TreeRow) => {
    const items = [...(root.current?.querySelectorAll<HTMLElement>(".it") ?? [])];
    const at = items.indexOf(event.currentTarget);
    const open = row.kind === "dir" && !collapsed.has(row.path);
    if (event.key === "ArrowDown") items[at + 1]?.focus();
    else if (event.key === "ArrowUp") items[at - 1]?.focus();
    else if (event.key === "Home") items[0]?.focus();
    else if (event.key === "End") items[items.length - 1]?.focus();
    else if (event.key === "ArrowRight" && row.kind === "dir") {
      if (!open) onToggle(row.path);
      else if (rows[at + 1]?.path.startsWith(`${row.path}/`)) items[at + 1]?.focus();
    } else if (event.key === "ArrowLeft") {
      if (open) onToggle(row.path);
      else focusRow(rows.find((r) => r.kind === "dir" && r.path === folderOf(row.path))?.path);
    } else if (event.key === "F2") setRenaming(row.path);
    else if (event.key === "/" && !event.metaKey && !event.ctrlKey && filterRef.current) filterRef.current.focus();
    else if (event.key === "Delete" || event.key === "Backspace") void remove(row);
    else return;
    event.preventDefault();
  };

  return (
    <>
    {project.files.length >= FILTER_FROM_FILES && (
      <label className="cp-flt">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><circle cx="7" cy="7" r="4.25" /><path d="m10.25 10.25 3.25 3.25" /></svg>
        <Typeahead
          listsMatches
          ref={filterRef}
          placeholder="Filter files"
          aria-label="Filter files"
          items={fileSuggestions}
          value={query}
          onChange={setQuery}
          onSubmit={() => root.current?.querySelector<HTMLElement>(".it")?.focus()}
          onKeyDown={(event) => {
            if (event.key === "Escape" && query) {
              event.preventDefault();
              event.stopPropagation();
              setQuery("");
            }
          }}
        />
        <kbd aria-hidden="true">/</kbd>
      </label>
    )}
    <div className="tree cpe-tree" ref={root} role="tree" aria-label="Project files" onPointerDown={() => setWanted(null)} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(null); }}
      onDragOver={(event) => { if (dragged === null && event.dataTransfer.types.includes("Files")) event.preventDefault(); }}
      onDrop={(event) => {
        // Rows handle their own drops; this catches a folder or zip dropped from outside anywhere on the list.
        if (dragged !== null || !event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        onDropFiles(event.dataTransfer);
      }}
    >
      <div className={`dir${over === "" ? " drop" : ""}`} {...dropOn("")}>{project.title || "project"}</div>
      {rows.map((row) =>
        renaming === row.path ? (
          <PathField
            key={row.path}
            level={row.level}
            initial={row.path}
            label={`New path for ${row.path}`}
            onDone={(to, byKey) => {
              setRenaming(null);
              const moved = to !== "" && to !== row.path && onRename(row.path, to);
              if (byKey) setWanted(moved ? to : row.path);
            }}
          />
        ) : (
          <div
            key={row.path}
            onContextMenu={(event: MouseEvent) => {
              event.preventDefault();
              setMenu({ row, x: event.clientX, y: event.clientY });
            }}
            className={`cpe-row${row.path === activePath ? " on" : ""}${over !== null && over === dropTarget(row) && dragged !== null && canDropInto(dragged, over) ? " drop" : ""}`}
            draggable
            onDragStart={(event) => {
              setDragged(row.path);
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("text/plain", row.path);
            }}
            onDragEnd={() => {
              setDragged(null);
              setOver(null);
            }}
            {...dropOn(dropTarget(row))}
          >
            <button
              type="button"
              role="treeitem"
              className={`it${row.kind === "dir" ? " dirit" : ""}${row.path === activePath ? " on" : ""}`}
              style={{ "--lv": row.level } as CSSProperties}
              data-path={row.path}
              tabIndex={row.path === tabStop ? 0 : -1}
              aria-level={row.level + 1}
              aria-expanded={row.kind === "dir" ? !collapsed.has(row.path) : undefined}
              aria-selected={row.kind === "file" ? row.path === activePath : undefined}
              onClick={() => (row.kind === "dir" ? onToggle(row.path) : onOpen(row.path))}
              onDoubleClick={() => setRenaming(row.path)}
              onFocus={() => setStop(row.path)}
              onKeyDown={(event) => move(event, row)}
            >
              {row.kind === "dir" ? (
                <>
                  <span className="xc" aria-hidden="true" />
                  <span className="fi dir" aria-hidden="true" />
                </>
              ) : (
                <>
                  <span className="xc0" aria-hidden="true" />
                  <span className="fi" data-ext={iconKey(row.path)} aria-hidden="true" />
                </>
              )}
              <span className="t">{row.name}</span>
              {row.kind === "file" && (
                <span className="b">
                  {project.entry === row.path && <em data-tip="Entry file">▶ </em>}
                  {(stepCounts.get(row.path) ?? 0) > 0 && stepCounts.get(row.path)}
                </span>
              )}
            </button>
            <span className="acts">
              <button type="button" aria-label={`Rename ${row.path}`} data-tip="Rename (F2)" onClick={() => setRenaming(row.path)}>
                {icon("M10.5 3.5l2 2L6 12l-3 1 1-3z")}
              </button>
              {row.kind === "file" && (
                <button
                  type="button"
                  aria-label={project.entry === row.path ? "Clear the entry file" : `Make ${row.path} the entry file`}
                  aria-pressed={project.entry === row.path}
                  data-tip={project.entry === row.path ? "Entry file: click to clear" : "Make the entry file"}
                  onClick={() => onSetEntry(project.entry === row.path ? null : row.path)}
                >
                  {icon("M5 3.5v9l7-4.5z")}
                </button>
              )}
              <button type="button" aria-label={`Delete ${row.path}`} data-tip="Delete" onClick={() => void remove(row)}>
                {icon("M3.5 5h9M6.5 5V3.5h3V5M5 5l.5 8h5L11 5")}
              </button>
            </span>
          </div>
        ),
      )}
      {shown && rows.length === 0 && <p className="cpe-hint">No file matches “{query}”.</p>}
      {adding ? (
        <PathField
          level={0}
          initial={adding.initial}
          label={adding.kind === "folder" ? "Path of the new folder" : "Path of the new file"}
          placeholder={adding.kind === "folder" ? "src/util" : "src/util/mod.rs"}
          onDone={(path, byKey) => {
            const kind = adding.kind;
            setAdding(null);
            // A bare folder prefix (just the menu's starting point) is nothing typed.
            const typed = path === "" || path === adding.initial ? null : kind === "folder" && !path.endsWith("/") ? `${path}/` : path;
            const row = typed === null ? null : onAdd(typed);
            if (byKey) setWanted(row ?? ADD);
          }}
        />
      ) : (
        <div className="cpe-add-row">
          <button type="button" className="cpe-add" data-path={ADD} onClick={() => setAdding({ kind: "file", initial: "" })}>
            <LineIcon name="plus" size={12} />
            File
          </button>
          <button type="button" className="cpe-add" onClick={() => setAdding({ kind: "folder", initial: "" })}>
            <LineIcon name="plus" size={12} />
            Folder
          </button>
          <button type="button" className="cpe-add" data-tip="Import a folder or zip, or drop one here" onClick={onImport}>
            Import…
          </button>
        </div>
      )}
      {project.files.length === 0 && !adding && <p className="cpe-hint">Type a path such as <code>src/util/mod.rs</code> and the folders appear.</p>}
    </div>
    {menu && (
      <TreeMenu
        at={menu}
        entry={project.entry}
        onClose={() => setMenu(null)}
        onRename={() => setRenaming(menu.row.path)}
        onNew={(kind) => setAdding({ kind, initial: `${dropTarget(menu.row)}${dropTarget(menu.row) === "" ? "" : "/"}` })}
        onSetEntry={(path) => onSetEntry(path)}
        onDelete={() => void remove(menu.row)}
      />
    )}
    </>
  );
}

const MENU_WIDTH = 214;

/** The right-click menu of a row: rename, new file or folder beside it, entry file, delete. */
function TreeMenu({ at, entry, onClose, onRename, onNew, onSetEntry, onDelete }: { at: MenuAt; entry: string | null; onClose: () => void; onRename: () => void; onNew: (kind: "file" | "folder") => void; onSetEntry: (path: string | null) => void; onDelete: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    const stop = onOutsidePress((target) => Boolean(ref.current?.contains(target)), onClose);
    const key = (event: globalThis.KeyboardEvent) => {
      const items = [...(ref.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
      const now = items.indexOf(document.activeElement as HTMLElement);
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        items[(now + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
      } else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", key, true);
    window.addEventListener("scroll", onClose, true);
    return () => {
      stop();
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("scroll", onClose, true);
    };
  }, [onClose]);
  const { row } = at;
  const act = (run: () => void) => () => {
    onClose();
    run();
  };
  return createPortal(
    <div ref={ref} className="k-menu" role="menu" aria-label={row.path} style={{ left: Math.min(at.x, window.innerWidth - MENU_WIDTH - 8), top: Math.min(at.y, window.innerHeight - 230), inlineSize: MENU_WIDTH }}>
      <MenuRow icon="edit" keys="F2" onClick={act(onRename)}>
        Rename
      </MenuRow>
      <MenuDivider />
      <MenuRow icon="file" onClick={act(() => onNew("file"))}>
        New file here
      </MenuRow>
      <MenuRow icon="folder" onClick={act(() => onNew("folder"))}>
        New folder here
      </MenuRow>
      {row.kind === "file" && (
        <MenuRow icon="play" onClick={act(() => onSetEntry(entry === row.path ? null : row.path))}>
          {entry === row.path ? "Clear the entry file" : "Make the entry file"}
        </MenuRow>
      )}
      <MenuDivider />
      <MenuRow icon="bin" bad keys="⌫" onClick={act(onDelete)}>
        Delete
      </MenuRow>
    </div>,
    document.body,
  );
}

/** A one-line path input: Enter keeps it, Escape drops it, leaving the field keeps what was typed. */
function PathField({ level, initial, label, placeholder, onDone }: { level: number; initial: string; label: string; placeholder?: string; onDone: (path: string, byKey: boolean) => void }) {
  const finished = useRef(false);
  // `byKey`: the writer is still at the keyboard, so focus goes back to the list; leaving by click leaves it where they put it.
  const finish = (value: string, byKey: boolean) => {
    if (finished.current) return;
    finished.current = true;
    onDone(value.trim(), byKey);
  };
  return (
    <div className="cpe-row">
      <input {...fieldProps("code")}
        className="cpe-path-in"
        style={{ "--lv": level } as CSSProperties}
        defaultValue={initial}
        aria-label={label}
        placeholder={placeholder}
        autoFocus
        onFocus={(event) => {
          // A starting folder from the menu keeps its place: the writer types after it.
          const input = event.currentTarget;
          if (initial.endsWith("/")) input.setSelectionRange(input.value.length, input.value.length);
          else input.select();
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key !== "Enter" && event.key !== "Escape") return;
          // Focus moves to a row as this key goes down; without this the row would take the same Enter as a click.
          event.preventDefault();
          finish(event.key === "Enter" ? event.currentTarget.value : "", true);
        }}
        onBlur={(event) => finish(event.currentTarget.value, false)}
      />
    </div>
  );
}
