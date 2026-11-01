/**
 * Wiki-book tree logic for the admin editor.
 *
 * The Library's Wiki collection reorders chapters by drag (`dropBefore`: the
 * dragged chapter takes the target's place, at the target's depth) and by
 * keyboard (Alt+arrows: `moveNode`, `indentNode`, `outdentNode`). Kept pure
 * and DOM-free so it's unit-testable.
 */
import type { AdminItem } from "./admin/types";
import { adminMetadata, docWiki } from "./metadata";
import type { DocStatus } from "./lifecycle";

export const UNASSIGNED = "__unassigned__";

/** Chapters nest at most this many levels below the top: chapter (0), sub-chapter (1). */
export const MAX_DEPTH = 1;

export type WikiTreeNode = {
  slug: string;
  title: string;
  status: DocStatus;
  children: WikiTreeNode[];
};

/** Groups AdminItem[] (kind === "wiki") into {book -> ordered tree}; chapters
 *  with no valid wiki metadata land under UNASSIGNED as a flat list. */
export function buildWikiTrees(rows: AdminItem[]): Map<string, WikiTreeNode[]> {
  const byBook = new Map<string, { slug: string; title: string; status: DocStatus; parent: string | null; order: number }[]>();
  const unassigned: WikiTreeNode[] = [];

  for (const row of rows) {
    if (row.kind !== "wiki") continue;
    const wiki = docWiki(adminMetadata(row));
    if (!wiki) {
      unassigned.push({ slug: row.slug, title: row.title, status: row.status, children: [] });
      continue;
    }
    const arr = byBook.get(wiki.book) ?? [];
    arr.push({ slug: row.slug, title: row.title, status: row.status, parent: wiki.parent, order: wiki.order });
    byBook.set(wiki.book, arr);
  }

  const trees = new Map<string, WikiTreeNode[]>();
  for (const [book, chapters] of byBook) trees.set(book, nestWithCycleRescue(chapters));
  unassigned.sort((a, b) => a.title.localeCompare(b.title));
  trees.set(UNASSIGNED, unassigned);
  return trees;
}

type BookRow = { slug: string; title: string; status: DocStatus; parent: string | null; order: number };

function nest(rows: BookRow[], parent: string | null, visited: Set<string>): WikiTreeNode[] {
  const known = new Set(rows.map((r) => r.slug));
  const siblings = rows
    .filter((r) => (r.parent && known.has(r.parent) ? r.parent : null) === parent)
    .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  return siblings.map((r) => {
    visited.add(r.slug);
    return {
      slug: r.slug,
      title: r.title,
      status: r.status,
      children: nest(rows, r.slug, visited),
    };
  });
}

/** A `parent` cycle (a's parent is b, b's parent is a) means neither is ever
 *  reachable from the true root, no matter how deep `nest` recurses — every
 *  row in the cycle has a technically "known" parent, so plain `nest` alone
 *  would silently drop the whole unreachable set. Surface it as extra flat
 *  top-level nodes instead. */
function nestWithCycleRescue(rows: BookRow[]): WikiTreeNode[] {
  const visited = new Set<string>();
  const tree = nest(rows, null, visited);
  const orphaned = rows.filter((r) => !visited.has(r.slug));
  orphaned.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  tree.push(...orphaned.map((r) => ({ slug: r.slug, title: r.title, status: r.status, children: [] as WikiTreeNode[] })));
  return tree;
}

function findWithParent(
  tree: WikiTreeNode[],
  slug: string,
): { siblings: WikiTreeNode[]; index: number; depth: number } | undefined {
  return findAt(tree, slug, 0);
}

function findAt(
  siblings: WikiTreeNode[],
  slug: string,
  depth: number,
): { siblings: WikiTreeNode[]; index: number; depth: number } | undefined {
  const index = siblings.findIndex((n) => n.slug === slug);
  if (index !== -1) return { siblings, index, depth };
  for (const node of siblings) {
    const found = findAt(node.children, slug, depth + 1);
    if (found) return found;
  }
  return undefined;
}

/** Deep-clones a tree so callers can mutate the copy without touching the original. */
function cloneTree(tree: WikiTreeNode[]): WikiTreeNode[] {
  return tree.map((n) => ({ ...n, children: cloneTree(n.children) }));
}

/** Swaps a node with its previous/next sibling. No-op at that boundary. */
export function moveNode(tree: WikiTreeNode[], slug: string, dir: "up" | "down"): WikiTreeNode[] {
  const next = cloneTree(tree);
  const found = findWithParent(next, slug);
  if (!found) return tree;
  const { siblings, index } = found;
  const target = dir === "up" ? index - 1 : index + 1;
  if (target < 0 || target >= siblings.length) return tree;
  [siblings[index], siblings[target]] = [siblings[target], siblings[index]];
  return next;
}

function subtreeHeight(node: WikiTreeNode): number {
  return node.children.length === 0 ? 0 : 1 + Math.max(...node.children.map(subtreeHeight));
}

/** Moves `slug` (with its sub-chapters) to just before `target`, as `target`'s
 *  sibling. No-op onto itself, into its own subtree, or past `MAX_DEPTH`. */
export function dropBefore(tree: WikiTreeNode[], slug: string, target: string): WikiTreeNode[] {
  if (slug === target) return tree;
  const next = cloneTree(tree);
  const from = findWithParent(next, slug);
  if (!from) return tree;
  const node = from.siblings[from.index];
  if (findWithParent(node.children, target)) return tree;
  from.siblings.splice(from.index, 1);
  const to = findWithParent(next, target);
  if (!to || to.depth + subtreeHeight(node) > MAX_DEPTH) return tree;
  to.siblings.splice(to.index, 0, node);
  return next;
}

/** Makes a node the last child of its previous sibling. No-op if there is no
 *  previous sibling, or if doing so would exceed `MAX_DEPTH`. */
export function indentNode(tree: WikiTreeNode[], slug: string): WikiTreeNode[] {
  const next = cloneTree(tree);
  const found = findWithParent(next, slug);
  if (!found) return tree;
  const { siblings, index, depth } = found;
  if (index === 0) return tree;
  if (depth + 1 > MAX_DEPTH) return tree;
  const [node] = siblings.splice(index, 1);
  siblings[index - 1].children.push(node);
  return next;
}

/** Makes a node the next sibling of its parent. No-op at the root. */
export function outdentNode(tree: WikiTreeNode[], slug: string): WikiTreeNode[] {
  const next = cloneTree(tree);
  const found = findParentOf(next, slug);
  if (!found) return tree;
  const { grandparentSiblings, parentIndex, parentNode, childIndex } = found;
  const [child] = parentNode.children.splice(childIndex, 1);
  grandparentSiblings.splice(parentIndex + 1, 0, child);
  return next;
}

function findParentOf(
  tree: WikiTreeNode[],
  slug: string,
): { grandparentSiblings: WikiTreeNode[]; parentIndex: number; parentNode: WikiTreeNode; childIndex: number } | undefined {
  for (let i = 0; i < tree.length; i++) {
    const childIndex = tree[i].children.findIndex((c) => c.slug === slug);
    if (childIndex !== -1) {
      return { grandparentSiblings: tree, parentIndex: i, parentNode: tree[i], childIndex };
    }
    const deeper = findParentOf(tree[i].children, slug);
    if (deeper) return deeper;
  }
  return undefined;
}

export type BookNodeReq = { slug: string; parent: string | null; order: number };

/** Flattens a tree into the `{slug, parent, order}[]` shape `POST
 *  /admin/wiki/reorder` expects — `order` is 1-based per sibling group. */
export function flattenForSave(tree: WikiTreeNode[]): BookNodeReq[] {
  const out: BookNodeReq[] = [];
  function walk(siblings: WikiTreeNode[], parent: string | null) {
    siblings.forEach((node, i) => {
      out.push({ slug: node.slug, parent, order: i + 1 });
      walk(node.children, node.slug);
    });
  }
  walk(tree, null);
  return out;
}
