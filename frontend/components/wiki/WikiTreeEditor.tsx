"use client";

import Link from "next/link";
import { MAX_DEPTH, indentNode, moveNode, outdentNode, type WikiTreeNode } from "../../lib/adminWiki";

type Op = (tree: WikiTreeNode[]) => WikiTreeNode[];

function NodeRow({
  node,
  depth,
  index,
  siblingCount,
  onOp,
}: {
  node: WikiTreeNode;
  depth: number;
  index: number;
  siblingCount: number;
  onOp: (op: Op) => void;
}) {
  return (
    <div className="wiki-mod-node" style={{ ["--depth" as string]: depth }}>
      <div className="wiki-mod-row">
        <span className="wiki-mod-title">{node.title}</span>
        <span className={`wiki-mod-status s-${node.status}`}>{node.status}</span>
        <span className="wiki-mod-spacer" />
        <div className="wiki-mod-controls">
          <button
            type="button"
            className="wiki-mod-btn"
            title="Outdent"
            disabled={depth === 0}
            onClick={() => onOp((tree) => outdentNode(tree, node.slug))}
          >
            ⇤
          </button>
          <button
            type="button"
            className="wiki-mod-btn"
            title="Indent"
            disabled={index === 0 || depth >= MAX_DEPTH}
            onClick={() => onOp((tree) => indentNode(tree, node.slug))}
          >
            ⇥
          </button>
          <button
            type="button"
            className="wiki-mod-btn"
            title="Move up"
            disabled={index === 0}
            onClick={() => onOp((tree) => moveNode(tree, node.slug, "up"))}
          >
            ▲
          </button>
          <button
            type="button"
            className="wiki-mod-btn"
            title="Move down"
            disabled={index === siblingCount - 1}
            onClick={() => onOp((tree) => moveNode(tree, node.slug, "down"))}
          >
            ▼
          </button>
          <Link
            href={`/admin/edit/${node.slug}`}
            className="wiki-mod-edit"
            onClick={(e) => e.stopPropagation()}
          >
            edit
          </Link>
        </div>
      </div>
      {node.children.length > 0 && (
        <div className="wiki-mod-children">
          {node.children.map((child, i) => (
            <NodeRow
              key={child.slug}
              node={child}
              depth={depth + 1}
              index={i}
              siblingCount={node.children.length}
              onOp={onOp}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/** One book's chapter tree with ▲▼ (reorder) and ⇤⇥ (indent/outdent) buttons
 *  — buttons, not drag-and-drop, matching the precedent `ListEditor` set for
 *  `:::diagram-sequence` steps rather than building nesting-aware drag. */
export function WikiTreeEditor({
  book,
  title,
  tree,
  onOp,
}: {
  book: string;
  title: string;
  tree: WikiTreeNode[];
  onOp: (op: Op) => void;
}) {
  return (
    <div className="wiki-mod">
      <div className="wiki-mod-head">
        <span className="wiki-mod-name">{title}</span>
        <span className="wiki-mod-count">{book}</span>
      </div>
      <div className="wiki-mod-tree">
        {tree.length === 0 && <div className="wiki-mod-empty">No chapters</div>}
        {tree.map((node, i) => (
          <NodeRow key={node.slug} node={node} depth={0} index={i} siblingCount={tree.length} onOp={onOp} />
        ))}
      </div>
    </div>
  );
}
