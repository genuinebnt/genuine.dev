"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { adminList, adminReorderBook, getToken, type AdminItem } from "../../../lib/auth";
import { UNASSIGNED, buildWikiTrees, flattenForSave, type WikiTreeNode } from "../../../lib/adminWiki";
import { WikiTreeEditor } from "../../../components/wiki/WikiTreeEditor";
import { PageHeader } from "../../../components/ui/PageHeader";
import AdminLogout from "../../../components/AdminLogout";

type Trees = Map<string, WikiTreeNode[]>;
type Op = (tree: WikiTreeNode[]) => WikiTreeNode[];

export default function AdminWikiPage() {
  const router = useRouter();
  const [rows, setRows] = useState<AdminItem[] | null>(null);
  const [trees, setTrees] = useState<Trees>(new Map());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!getToken()) {
      router.push("/admin/login");
      return;
    }
    adminList()
      .then((r) => {
        setRows(r);
        setTrees(buildWikiTrees(r));
      })
      .catch(() => router.push("/admin/login"));
  }, [router]);

  const books = useMemo(
    () => [...trees.keys()].filter((id) => id !== UNASSIGNED).sort((a, b) => a.localeCompare(b)),
    [trees],
  );
  const bookTitle = (book: string) => rows?.find((r) => r.slug === book)?.title ?? book;

  async function applyOp(book: string, op: Op) {
    const before = trees.get(book) ?? [];
    const after = op(before);
    if (after === before) return;

    const next = new Map(trees);
    next.set(book, after);
    setTrees(next);
    try {
      await adminReorderBook(book, flattenForSave(after));
      setError(null);
    } catch {
      const rollback = new Map(trees);
      rollback.set(book, before);
      setTrees(rollback);
      setError(`Failed to update "${bookTitle(book)}" — nothing was changed.`);
    }
  }

  const unassigned = trees.get(UNASSIGNED) ?? [];

  return (
    <div className="admin-page">
      <PageHeader
        eyebrow="Admin"
        title={`Wiki${books.length ? ` · ${books.length}` : ""}`}
        action={
          <div className="admin-toolbar">
            <Link className="btn ghost" href="/admin">
              ← Content
            </Link>
            <AdminLogout />
          </div>
        }
      />

      {error && <div className="series-mod-error">{error}</div>}

      {rows === null ? (
        <p className="muted">Loading…</p>
      ) : (
        <div className="wiki-mod-list">
          {books.length === 0 && unassigned.length === 0 && (
            <p className="muted" style={{ fontFamily: "var(--mono)", fontSize: "12px" }}>
              No wiki chapters yet.
            </p>
          )}
          {books.map((book) => (
            <WikiTreeEditor
              key={book}
              book={book}
              title={bookTitle(book)}
              tree={trees.get(book) ?? []}
              onOp={(op) => applyOp(book, op)}
            />
          ))}
          {unassigned.length > 0 && (
            <div className="wiki-mod">
              <div className="wiki-mod-head">
                <span className="wiki-mod-name">Unassigned wiki chapters</span>
              </div>
              <p className="muted" style={{ fontFamily: "var(--mono)", fontSize: "12px", padding: "0 4px 8px" }}>
                Set a book in the editor&apos;s Meta tab to place these into a tree.
              </p>
              <div className="wiki-mod-tree">
                {unassigned.map((n) => (
                  <div key={n.slug} className="wiki-mod-node">
                    <div className="wiki-mod-row">
                      <span className="wiki-mod-title">{n.title}</span>
                      <span className={`wiki-mod-status s-${n.status}`}>{n.status}</span>
                      <span className="wiki-mod-spacer" />
                      <Link href={`/admin/edit/${n.slug}`} className="wiki-mod-edit">
                        edit
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
