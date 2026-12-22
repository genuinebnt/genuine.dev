"use client";

import { Fragment, useState, type CSSProperties, type KeyboardEvent } from "react";
import Link from "next/link";
import { dropBefore, indentNode, moveNode, outdentNode } from "../../../lib/adminWiki";
import { usePhone } from "../../../lib/phone";
import EmptyState from "../../ui/EmptyState";
import RefusedNote from "../../ui/RefusedNote";
import StatusLabel from "../../ui/StatusLabel";
import { docStatusKind } from "../../../lib/statusLabel";
import { useChangedMark } from "../../../hooks/useSiteChanges";
import { flatten, useWikiTrees, type Op, type WikiChaptersProps, type WikiModel } from "./useWikiTrees";
import WikiChaptersPhone from "./WikiChaptersPhone";

const COLUMNS = { gridTemplateColumns: "116px minmax(0,1fr) 80px" } as CSSProperties;

/**
 * The Wiki collection's list: each book with its chapters in reading order. On a phone that is a card per book
 * (`WikiChaptersPhone`); wider, the table below.
 */
export default function WikiChapters(props: WikiChaptersProps) {
  const model = useWikiTrees(props);
  const phone = usePhone();
  if (model.books.length === 0 && model.unassigned.length === 0) {
    return <EmptyState title="No wiki pages match" text="Write a wiki page and set its book in the editor to start a book here." />;
  }
  return phone ? <WikiChaptersPhone model={model} /> : <WikiTable model={model} />;
}

/**
 * Drag a chapter onto another to take its place (and its depth); with a row focused, Alt+↑/↓ moves it and Alt+←/→
 * outdents or indents it. Each move saves at once and rolls back if the server refuses.
 */
function WikiTable({ model }: { model: WikiModel }) {
  const changed = useChangedMark();
  const [dragging, setDragging] = useState<{ book: string; slug: string } | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const { trees, books, titleOf, reorder, apply, unassigned } = model;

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
