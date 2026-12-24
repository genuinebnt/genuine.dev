"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { useChangedMark } from "../../../hooks/useSiteChanges";
import { indentNode, moveNode, outdentNode, type WikiTreeNode } from "../../../lib/adminWiki";
import { plural } from "../../../lib/plural";
import { docStatusKind } from "../../../lib/statusLabel";
import type { MenuIconName } from "../../ui/menuIcons";
import RefusedNote from "../../ui/RefusedNote";
import StatusLabel from "../../ui/StatusLabel";
import PhoneRowMenu, { type RowAction } from "./PhoneRowMenu";
import { flatten, type Op, type WikiModel } from "./useWikiTrees";

/** The Wiki collection on a phone: one card per book, its chapters indented by depth, each with a "⋯" to move it. */
export default function WikiChaptersPhone({ model }: { model: WikiModel }) {
  const changed = useChangedMark();
  const { trees, books, titleOf, reorder, apply, unassigned } = model;

  const row = (node: WikiTreeNode, depth: number, actions: RowAction[]) => (
    <div key={node.slug} className="lb-ph-row wiki" style={{ "--depth": depth } as CSSProperties} {...changed(node.slug)}>
      <Link href={`/admin/edit/${node.slug}`}>
        <b>{node.title}</b>
        <span className="m">
          <StatusLabel kind={docStatusKind(node.status)} />
        </span>
      </Link>
      <PhoneRowMenu title={node.title} actions={actions} />
    </div>
  );
  const open = (slug: string): RowAction => ({ label: "Open in the editor", icon: "edit", href: `/admin/edit/${slug}` });

  return (
    <div className="lb-ph">
      {books.map((book) => {
        const tree = trees.get(book) ?? [];
        const pages = flatten(tree);
        // A move that would leave the tree as it is has nowhere to go.
        const move = (label: string, icon: MenuIconName, op: Op): RowAction => ({ label, icon, disabled: op(tree) === tree, run: () => apply(book, op) });
        return (
          <section key={book} className="lb-ph-group" aria-label={titleOf(book)}>
            <header className="lb-ph-head">
              <h2>{titleOf(book)}</h2>
              <span className="m">
                {plural(pages.length, "page")}
              </span>
            </header>
            {reorder.refusalOf(book) && <RefusedNote reason={reorder.refusalOf(book)?.reason} onRetry={() => void reorder.retry(book)} />}
            {pages.map(({ node, depth }) =>
              row(node, depth, [
                move("Move up", "up", (t) => moveNode(t, node.slug, "up")),
                move("Move down", "down", (t) => moveNode(t, node.slug, "down")),
                move("Indent", "indent", (t) => indentNode(t, node.slug)),
                move("Outdent", "outdent", (t) => outdentNode(t, node.slug)),
                open(node.slug),
              ]),
            )}
          </section>
        );
      })}
      {unassigned.length > 0 && (
        <section className="lb-ph-group" aria-label="No book yet">
          <header className="lb-ph-head">
            <h2>No book yet</h2>
            <span className="m">set one in the editor</span>
          </header>
          {unassigned.map((node) => row(node, 0, [open(node.slug)]))}
        </section>
      )}
    </div>
  );
}
