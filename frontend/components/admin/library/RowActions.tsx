import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";
import type { AdminItem } from "../../../lib/admin/types";
import { publicDocPath } from "../../../lib/cmsPages";
import type { DocStatus } from "../../../lib/lifecycle";

export interface RowHandlers {
  onLifecycle: (next: DocStatus, at?: string | null) => void;
  onDelete: () => void;
  onDuplicate: () => void;
}

/**
 * What can be done to a document in its state: open and view it, the lifecycle moves it allows, duplicate and delete. The items of
 * the row's "⋯" menu, and on a phone of its sheet. `pick` wraps each choice, so the menu or sheet closes first; `onOpen` takes over
 * the link to the editor where something has to close before the page changes. `children` go before Duplicate.
 */
export default function RowActions({ row, onLifecycle, onDelete, onDuplicate, onSchedule, pick, onOpen, children }: RowHandlers & {
  row: AdminItem;
  onSchedule: () => void;
  pick: (run: () => void) => () => void;
  onOpen?: (href: string) => void;
  children?: ReactNode;
}) {
  const live = publicDocPath(row);
  const editor = `/admin/edit/${row.slug}`;
  const open = (event: MouseEvent) => {
    // A new tab or window is the browser's to open.
    if (!onOpen || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    onOpen(editor);
  };
  return (
    <>
      <Link role="menuitem" href={editor} onClick={open}>
        Open in editor
      </Link>
      {live && (
        <a role="menuitem" href={live} target="_blank" rel="noreferrer">
          {row.status === "published" ? "View live" : "Preview"}
        </a>
      )}
      {row.status !== "published" && (
        <button role="menuitem" type="button" onClick={pick(() => onLifecycle("published"))}>
          Publish now
        </button>
      )}
      {row.status !== "published" && (
        <button role="menuitem" type="button" onClick={onSchedule}>
          {row.status === "scheduled" ? "Reschedule" : "Schedule"}
        </button>
      )}
      {row.status !== "draft" && (
        <button role="menuitem" type="button" onClick={pick(() => onLifecycle("draft"))}>
          {row.status === "scheduled" ? "Unschedule" : "Move to draft"}
        </button>
      )}
      {children}
      <button role="menuitem" type="button" onClick={pick(onDuplicate)}>
        Duplicate
      </button>
      <button role="menuitem" type="button" className="bad" onClick={pick(onDelete)}>
        Delete
      </button>
    </>
  );
}
