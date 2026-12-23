"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import type { GraphNode } from "../../lib/api";
import { linksLabel, listSummary, stepRow, type ListGroup, type ListSort } from "../../lib/graphList";
import EmptyState from "../ui/EmptyState";

/** What the Graph | List switch offers; the canvas is the other view. */
export type GraphView = "graph" | "list";

/**
 * The graph as a list (M352): the pages the canvas would draw, grouped by topic, each with its link count.
 * Rows are real buttons in reading order, so a keyboard or a screen reader walks them the way a sighted reader
 * scans the canvas; the arrow keys move between rows and a row opens the same inspector as a node does.
 */
export default function GraphList({
  groups,
  sort,
  selected,
  onSelect,
  onClearFilters,
  filtered,
}: {
  groups: ListGroup[];
  sort: ListSort;
  selected: string | null;
  onSelect: (node: GraphNode) => void;
  onClearFilters: () => void;
  /** Whether any filter is hiding pages, so an empty list can offer to clear them. */
  filtered: boolean;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const rows = groups.flatMap((group) => group.rows);
  // One row is in the tab order (the selected one, else the first); the arrows move between the rest.
  const [focused, setFocused] = useState<string | null>(null);
  const tabStop = rows.find((row) => row.node.slug === (focused ?? selected))?.node.slug ?? rows[0]?.node.slug;

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const buttons = [...(listRef.current?.querySelectorAll<HTMLButtonElement>("button.gr-lrow") ?? [])];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    event.preventDefault();
    buttons[stepRow(at, event.key, buttons.length)]?.focus();
  }

  if (rows.length === 0) {
    return (
      <div className="gr-list" data-tile="graph-list">
        <p className="k-spoken" role="status">{listSummary(groups, sort)}</p>
        <EmptyState
          title="No pages match"
          text={filtered ? "The filters hide every page. Clear them to see the whole graph." : "There is nothing to list yet."}
          action={filtered ? <button type="button" className="k-btn" onClick={onClearFilters}>Clear filters</button> : undefined}
        />
      </div>
    );
  }

  return (
    <div className="gr-list" data-tile="graph-list" ref={listRef} onKeyDown={onKeyDown}>
      <p className="k-spoken" role="status">{listSummary(groups, sort)}</p>
      {groups.map((group) => (
        <section key={group.topic} className="gr-lgrp" aria-labelledby={`gr-lg-${group.topic}`}>
          <h3 className="gr-lk" id={`gr-lg-${group.topic}`}>
            {group.topic} · {group.rows.length}
          </h3>
          <ul>
            {group.rows.map(({ node, links }) => (
              <li key={node.slug}>
                <button
                  type="button"
                  className={`gr-lrow${selected === node.slug ? " on" : ""}`}
                  aria-current={selected === node.slug ? "true" : undefined}
                  tabIndex={node.slug === tabStop ? 0 : -1}
                  onFocus={() => setFocused(node.slug)}
                  onClick={() => onSelect(node)}
                >
                  {node.title}
                  <span className="gr-lm">{linksLabel(links)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
