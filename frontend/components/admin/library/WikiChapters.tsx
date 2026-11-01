"use client";

import { Fragment, useEffect, useMemo, useState, type CSSProperties, type KeyboardEvent } from "react";
import Link from "next/link";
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
import { STATUS_PILL, type LibraryRow } from "../../../lib/library";

type Op = (tree: WikiTreeNode[]) => WikiTreeNode[];
const COLUMNS = { gridTemplateColumns: "94px minmax(0,1fr) 80px" } as CSSProperties;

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
  const [trees, setTrees] = useState(() => buildWikiTrees(rows));
  const [dragging, setDragging] = useState<{ book: string; slug: string } | null>(null);
  const [target, setTarget] = useState<string | null>(null);

  useEffect(() => setTrees(buildWikiTrees(rows)), [rows]);

  const books = useMemo(
    () => [...trees.keys()].filter((id) => id !== UNASSIGNED).sort((a, b) => a.localeCompare(b)),
    [trees],
  );
  const titleOf = (slug: string) => rows.find((r) => r.slug === slug)?.title ?? slug;

  async function apply(book: string, op: Op) {
    const before = trees.get(book) ?? [];
    const after = op(before);
    if (after === before) return;
    setTrees((current) => new Map(current).set(book, after));
    try {
      await adminReorderBook(book, flattenForSave(after));
      onError(null);
      onSaved();
    } catch (e) {
      setTrees((current) => new Map(current).set(book, before));
      onError(failureReason(e, `Couldn't reorder "${titleOf(book)}". Nothing changed.`));
    }
  }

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
    void apply(book, op);
  }

  const unassigned = trees.get(UNASSIGNED) ?? [];
  if (books.length === 0 && unassigned.length === 0) {
    return (
      <div className="k-empty">
        <h4>No wiki pages match</h4>
        <p>Write a wiki page and set its book in the editor to start a book here.</p>
      </div>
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
          {flatten(trees.get(book) ?? []).map(({ node, depth }) => {
            const pill = STATUS_PILL[node.status];
            return (
              <div
                key={node.slug}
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
                  if (dragging?.book === book) void apply(book, (t) => dropBefore(t, dragging.slug, node.slug));
                  setDragging(null);
                  setTarget(null);
                }}
              >
                <span>
                  <span className={`k-pill c ${pill.className}`}>{pill.label}</span>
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
                <span className={`k-pill c ${STATUS_PILL[node.status].className}`}>{STATUS_PILL[node.status].label}</span>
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
