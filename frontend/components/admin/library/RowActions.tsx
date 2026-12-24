import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";
import type { AdminItem } from "../../../lib/admin/types";
import { publicDocPath } from "../../../lib/cmsPages";
import type { DocStatus } from "../../../lib/lifecycle";
import { MenuDivider, MenuFace, MenuRow } from "../../ui/MenuRow";

export interface RowHandlers {
  onLifecycle: (next: DocStatus, at?: string | null) => void;
  onDelete: () => void;
  onDuplicate: () => void;
}

/**
 * What can be done to a document in its state: open and view it, the lifecycle moves it allows, duplicate and delete. The items of
 * the row's "⋯" menu, and on a phone of its sheet. `pick` wraps each choice, so the menu or sheet closes first; `onOpen` takes over
 * the link to the editor where something has to close before the page changes. `children` go before Delete.
 */
export default function RowActions({ row, onLifecycle, onDelete, onDuplicate, onSchedule, pick, onOpen, children }: RowHandlers & {
  row: AdminItem;
  onSchedule: () => void;
  pick: (run: () => void) => () => void;
  onOpen?: (href: string) => void;
  children?: ReactNode;
}) {
  const live = row.status === "published" ? publicDocPath(row) : null;
  const editor = `/admin/edit/${row.slug}`;
  const preview = `${editor}?preview`;
  const open = (href: string) => (event: MouseEvent) => {
    // A new tab or window is the browser's to open.
    if (!onOpen || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    onOpen(href);
  };
  const draft = row.status !== "published";
  return (
    <>
      <Link className="k-mi" role="menuitem" href={editor} onClick={open(editor)}>
        <MenuFace icon="edit">Open in editor</MenuFace>
      </Link>
      {live && (
        <a className="k-mi" role="menuitem" href={live} target="_blank" rel="noreferrer">
          <MenuFace icon="out">View live</MenuFace>
        </a>
      )}
      {draft && (
        <Link className="k-mi" role="menuitem" href={preview} onClick={open(preview)}>
          <MenuFace icon="eye">Preview</MenuFace>
        </Link>
      )}
      <MenuDivider />
      {draft && (
        <MenuRow icon="up" onClick={pick(() => onLifecycle("published"))}>
          Publish now
        </MenuRow>
      )}
      {draft && (
        <MenuRow icon="clock" onClick={onSchedule}>
          {row.status === "scheduled" ? "Reschedule" : "Schedule"}
        </MenuRow>
      )}
      {row.status !== "draft" && (
        <MenuRow icon="draft" onClick={pick(() => onLifecycle("draft"))}>
          {row.status === "scheduled" ? "Unschedule" : "Move to draft"}
        </MenuRow>
      )}
      <MenuRow icon="duplicate" onClick={pick(onDuplicate)}>
        Duplicate
      </MenuRow>
      {children}
      <MenuDivider />
      <MenuRow icon="bin" bad onClick={pick(onDelete)}>
        Delete
      </MenuRow>
    </>
  );
}
