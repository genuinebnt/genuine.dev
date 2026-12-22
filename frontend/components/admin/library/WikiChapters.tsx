"use client";

import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import Link from "next/link";
import { useOptimisticAction } from "../../../hooks/useOptimisticAction";
import { adminReorderBook, failureReason } from "../../../lib/admin/client";
import {
  UNASSIGNED,
  buildWikiTrees,
  dropBefore,
  flattenForSave,
  indentNode,
  moveNode,
  outdentNode,
  type WikiTreeNode,
} from "../../../lib/adminWiki";
import { type LibraryRow } from "../../../lib/library";
import EmptyState from "../../ui/EmptyState";
import RefusedNote from "../../ui/RefusedNote";
import StatusLabel from "../../ui/StatusLabel";
import { docStatusKind } from "../../../lib/statusLabel";
import { useChangedMark } from "../../../hooks/useSiteChanges";

type Op = (tree: WikiTreeNode[]) => WikiTreeNode[];
const COLUMNS = { gridTemplateColumns: "116px minmax(0,1fr) 80px" } as CSSProperties;

function flatten(tree: WikiTreeNode[], depth = 0): { node: WikiTreeNode; depth: number }[] {
  return tree.flatMap((node) => [{ node, depth }, ...flatten(node.children, depth + 1)]);
}

/**
 * The Wiki collection's list: each book with its chapters in reading order. Drag a
 * chapter onto another to take its place (and its depth); with a row focused,
 * Alt+↑/↓ moves it and Alt+←/→ outdents or indents it. Each move saves at once and
 * rolls back if the server refuses.
 */
export default function WikiChapters({
  rows,
  onError,
  onSaved,
}: {
  rows: LibraryRow[];
  onError: (message: string | null) => void;
  onSaved: () => void;
}) {
  const changed = useChangedMark();
  const [trees, setTrees] = useState(() => buildWikiTrees(rows));
  const [dragging, setDragging] = useState<{ book: string; slug: string } | null>(null);
  const [target, setTarget] = useState<string | null>(null);

  useEffect(() => setTrees(buildWikiTrees(rows)), [rows]);

  const books = useMemo(
    () => [...trees.keys()].filter((id) => id !== UNASSIGNED).sort((a, b) => a.localeCompare(b)),
    [trees],
  );
  const titleOf = (slug: string) => rows.find((r) => r.slug === slug)?.title ?? slug;

  // The chapters move at once; a refusal puts the book back as it was and the book says so (M358).
  const treesNow = useRef(trees);
  useEffect(() => {
    treesNow.current = trees;
  });
  const moving = useRef(new Map<string, { before: WikiTreeNode[]; after: WikiTreeNode[] }>());
  const reorder = useOptimisticAction<{ book: string; op: Op }>({
    keyOf: ({ book }) => book,
    apply: ({ book, op }) => {
      const before = treesNow.current.get(book) ?? [];
      const after = op(before);
      moving.current.set(book, { before, after });
      setTrees((current) => new Map(current).set(book, after));
    },
    send: ({ book }) => adminReorderBook(book, flattenForSave(moving.current.get(book)?.after ?? [])),
    rollback: ({ book }) => setTrees((current) => new Map(current).set(book, moving.current.get(book)?.before ?? [])),
    settle: () => {
      onError(null);
      onSaved();
    },
    reasonOf: (error) => failureReason(error, "Nothing changed."),
  });
  const apply = (book: string, op: Op) => {
    if (op(trees.get(book) ?? []) !== (trees.get(book) ?? [])) void reorder.run({ book, op });
  };

  function onKey(book: string, slug: string, e: KeyboardEvent) {
    if (!e.altKey) return;
    const ops: Record<string, Op> = {
      ArrowUp: (t) => moveNode(t, slug, "up"),
      ArrowDown: (t) => moveNode(t, slug, "down"),
      ArrowLeft: (t) => outdentNode(t, slug),
      ArrowRight: (t) => indentNode(t, slug),
    };
    const op = ops[e.key];
    if (!op) return;
    e.preventDefault();
    apply(book, op);
  }

  const unassigned = trees.get(UNASSIGNED) ?? [];
  if (books.length === 0 && unassigned.length === 0) {
    return (
      <EmptyState title="No wiki pages match" text="Write a wiki page and set its book in the editor to start a book here." />
    );
  }

  return (
    <div className="k-tbl lb-wiki">
      <div className="k-tr th" style={COLUMNS}>
        <span>Status</span>
        <span>Chapter</span>
        <span />
      </div>
      {books.map((book) => (
        <Fragment key={book}>
          <div className="k-tr grp" style={{ gridTemplateColumns: "1fr auto" }}>
            <span>{titleOf(book)}</span>
            <span>{flatten(trees.get(book) ?? []).length} pages</span>
          </div>
          {reorder.refusalOf(book) && (
            <RefusedNote reason={reorder.refusalOf(book)?.reason} onRetry={() => void reorder.retry(book)} />
          )}
          {flatten(trees.get(book) ?? []).map(({ node, depth }) => {
            return (
              <div
                key={node.slug}
                {...changed(node.slug)}
                className={`k-tr${target === node.slug ? " drop" : ""}`}
                style={{ ...COLUMNS, "--depth": depth } as CSSProperties}
                draggable
                tabIndex={0}
                aria-label={`${node.title}, level ${depth + 1}. Alt and arrow keys to move.`}
                onKeyDown={(e) => onKey(book, node.slug, e)}
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = "move";
                  setDragging({ book, slug: node.slug });
                }}
                onDragEnd={() => {
                  setDragging(null);
                  setTarget(null);
                }}
                onDragOver={(e) => {
                  if (dragging?.book !== book) return;
                  e.preventDefault();
                  setTarget(node.slug);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragging?.book === book) apply(book, (t) => dropBefore(t, dragging.slug, node.slug));
                  setDragging(null);
                  setTarget(null);
                }}
              >
                <span>
                  <StatusLabel kind={docStatusKind(node.status)} />
                </span>
                <span className="k-pt">{node.title}</span>
                <Link className="k-num" href={`/admin/edit/${node.slug}`}>
                  edit
                </Link>
              </div>
            );
          })}
        </Fragment>
      ))}
      {unassigned.length > 0 && (
        <>
          <div className="k-tr grp" style={{ gridTemplateColumns: "1fr auto" }}>
            <span>No book yet</span>
            <span>set one in the editor</span>
          </div>
          {unassigned.map((node) => (
            <div key={node.slug} className="k-tr" style={COLUMNS}>
              <span>
                <StatusLabel kind={docStatusKind(node.status)} />
              </span>
              <span className="k-pt">{node.title}</span>
              <Link className="k-num" href={`/admin/edit/${node.slug}`}>
                edit
              </Link>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
