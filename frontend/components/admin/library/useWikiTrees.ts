"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useOptimisticAction } from "../../../hooks/useOptimisticAction";
import { adminReorderBook, failureReason } from "../../../lib/admin/client";
import { UNASSIGNED, buildWikiTrees, flattenForSave, type WikiTreeNode } from "../../../lib/adminWiki";
import { type LibraryRow } from "../../../lib/library";

export type Op = (tree: WikiTreeNode[]) => WikiTreeNode[];

export type WikiChaptersProps = {
  rows: LibraryRow[];
  onError: (message: string | null) => void;
  onSaved: () => void;
};

export type WikiModel = ReturnType<typeof useWikiTrees>;

export function flatten(tree: WikiTreeNode[], depth = 0): { node: WikiTreeNode; depth: number }[] {
  return tree.flatMap((node) => [{ node, depth }, ...flatten(node.children, depth + 1)]);
}

/** The books as they stand and the moves on them, shared by the desktop table and the phone's cards. */
export function useWikiTrees({ rows, onError, onSaved }: WikiChaptersProps) {
  const [trees, setTrees] = useState(() => buildWikiTrees(rows));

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

  return { trees, books, titleOf, reorder, apply, unassigned: trees.get(UNASSIGNED) ?? [] };
}
