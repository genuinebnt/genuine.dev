"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Select } from "@/components/ui/Select";
import BulkEditWithAi from "../admin/editAi/BulkEditWithAi";
import { Typeahead } from "@/components/ui/Typeahead";
import { adminMetadata } from "../../lib/metadata";
import {
  KIND_LABEL,
  REFERENCE_KINDS,
  REFERENCE_LIMITS,
  blankReference,
  draftProblem,
  kindForUrl,
  moveDraft,
  postReferences,
  referencesFromDrafts,
  type ReferenceDraft,
} from "../../lib/references";
import { Fold } from "./Fold";
import { useFoundReferences } from "./FoundReferences";
import { SuggestedReferences } from "./SuggestedReferences";
import { toList } from "../../lib/editor/formState";
import { blockAtLine } from "../../lib/editor/blockLines";
import { draftBlockTexts } from "../../lib/editor/referenceTies";
import { ReferenceTie } from "./ReferenceTie";
import { ReferenceHealth } from "./ReferenceHealth";
import { useSetField } from "./useSetField";
import type { EditorSession } from "./useEditorSession";
import CloseIcon from "../ui/CloseIcon";
import ErrorNote from "../ui/ErrorNote";

const KIND_OPTIONS = REFERENCE_KINDS.map((kind) => ({ value: kind, label: KIND_LABEL[kind] }));

const Arrow = ({ down }: { down?: boolean }) => (
  <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <path d={down ? "m3 4.5 3 3 3-3" : "m3 7.5 3-3 3 3"} />
  </svg>
);

/**
 * The inspector's References fold: the papers, blogs, articles and videos a post draws on, shown after
 * its body. Rows reorder with the arrows; authors already used on other posts are offered as you type.
 */
export function ReferencesFold({ session }: { session: EditorSession }) {
  const { fields, docs } = session;
  const setField = useSetField();
  const rows = fields.references;
  const [aiOpen, setAiOpen] = useState(false);

  const knownAuthors = useMemo(() => {
    const authors = new Set<string>();
    docs.forEach((doc) => postReferences(adminMetadata(doc)).forEach((reference) => reference.author && authors.add(reference.author)));
    return [...authors].sort().map((author) => ({ value: author }));
  }, [docs]);

  const { editor, renderer, markdown } = session;
  const paragraphAt = useCallback(
    (line: number): number | null => {
      const block = blockAtLine(editor.state.doc, markdown(), line, (node) => renderer.serialize(editor.schema.topNodeType.create(null, node)));
      return block ? editor.state.doc.resolve(block.from).index(0) + 1 : null;
    },
    [editor, renderer, markdown],
  );

  // The draft's text is read again as it is edited (not on every key), so a row can say when its sentence is gone.
  const anyTied = rows.some((row) => row.cite);
  const [blocks, setBlocks] = useState<string[]>(() => draftBlockTexts(editor.state.doc));
  useEffect(() => {
    if (!anyTied) return;
    let timer: number | undefined;
    const read = () => setBlocks(draftBlockTexts(editor.state.doc));
    const soon = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(read, 400);
    };
    read();
    editor.on("update", soon);
    return () => {
      window.clearTimeout(timer);
      editor.off("update", soon);
    };
  }, [editor, anyTied]);

  const change = (key: string, patch: Partial<ReferenceDraft>) =>
    setField("references", rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  const saved = referencesFromDrafts(rows).length;
  const acceptIntoDraft = async (saves: { id: string; changes: Record<string, string> }[]) => {
    const byKey = new Map(saves.map((save) => [save.id, save.changes]));
    setField("references", rows.map((row) => ({ ...row, ...byKey.get(row.key) })));
  };

  const found = useFoundReferences({ markdown, rows, paragraphAt, onAdd: (drafts) => setField("references", [...rows, ...drafts]) });

  return (
    <Fold id="references" icon="references" title="References" hint={saved ? `${saved} listed under the post` : "Papers, posts and videos under the post"}>
      <div className="ed-refs">
        <ReferenceHealth rows={rows} blocks={blocks} onChange={(next) => setField("references", next)} />
        {rows.map((row, index) => {
          const problem = draftProblem(row);
          return (
            <div key={row.key} className="ed-ref" role="group" aria-label={`Reference ${index + 1}`}>
              <div className="ed-ref-bar">
                <Select
                  ariaLabel={`Reference ${index + 1} type`}
                  value={row.kind}
                  onChange={(kind) => change(row.key, { kind: kind as ReferenceDraft["kind"] })}
                  options={KIND_OPTIONS}
                />
                <button type="button" className="k-btn xs" aria-label={`Move reference ${index + 1} up`} disabled={index === 0} onClick={() => setField("references", moveDraft(rows, index, index - 1))}>
                  <Arrow />
                </button>
                <button type="button" className="k-btn xs" aria-label={`Move reference ${index + 1} down`} disabled={index === rows.length - 1} onClick={() => setField("references", moveDraft(rows, index, index + 1))}>
                  <Arrow down />
                </button>
                <button type="button" className="k-btn xs" aria-label={`Remove reference ${index + 1}`} onClick={() => setField("references", rows.filter((other) => other.key !== row.key))}>
                  <CloseIcon size={14} />
                </button>
              </div>
              <input {...fieldProps("text")} className="k-inp" placeholder="Title" aria-label={`Reference ${index + 1} title`} maxLength={REFERENCE_LIMITS.title} value={row.title} onChange={(event) => change(row.key, { title: event.target.value })} />
              <input {...fieldProps("url")}
                className="k-inp mono"
                placeholder="https://"
                aria-label={`Reference ${index + 1} address`}
                maxLength={REFERENCE_LIMITS.url}
                value={row.url}
                onChange={(event) => change(row.key, { url: event.target.value, kind: kindForUrl(event.target.value, row.kind) })}
              />
              <Typeahead
                type="text"
                className="k-inp"
                placeholder="Author, channel or site"
                aria-label={`Reference ${index + 1} author`}
                maxLength={REFERENCE_LIMITS.author}
                value={row.author}
                onChange={(author) => change(row.key, { author })}
                items={knownAuthors}
              />
              <input {...fieldProps("text")} className="k-inp" placeholder="Why it is listed (optional)" aria-label={`Reference ${index + 1} note`} maxLength={REFERENCE_LIMITS.note} value={row.note} onChange={(event) => change(row.key, { note: event.target.value })} />
              <ReferenceTie editor={editor} blocks={blocks} cite={row.cite} onChange={(cite) => change(row.key, { cite })} />
              {problem && <ErrorNote>{problem}: this one is not saved yet.</ErrorNote>}
            </div>
          );
        })}
        {aiOpen && rows.length > 0 && (
          <BulkEditWithAi
            kind="reference"
            toDraft
            items={rows.map((row, index) => ({ id: row.key, label: row.title.trim() || `Reference ${index + 1}`, values: { title: row.title, author: row.author, note: row.note } }))}
            onSave={acceptIntoDraft}
            onClose={() => setAiOpen(false)}
          />
        )}
        <div className="ed-refs-acts">
          {rows.length < REFERENCE_LIMITS.count && (
            <button type="button" className="k-btn xs" onClick={() => setField("references", [...rows, blankReference()])}>
              Add a reference
            </button>
          )}
          {found.button}
          {rows.length > 0 && (
            <button type="button" className="k-btn xs" aria-expanded={aiOpen} onClick={() => setAiOpen(!aiOpen)}>
              ✦ Edit all
            </button>
          )}
          <SuggestedReferences title={fields.title} tags={toList(fields.tags)} rows={rows} editor={editor} storageKey={fields.slug || "new"} onAdd={(draft) => setField("references", [...rows, draft])} />
          {found.list}
        </div>
        <span className="k-help">Shown after the post. Paste a YouTube link and it becomes a video.</span>
      </div>
    </Fold>
  );
}
