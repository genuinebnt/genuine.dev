"use client";

import { copyText } from "../../lib/copyCheck";
import { useMemo, useState } from "react";
import { useEditorState } from "@tiptap/react";
import type { Cutting } from "../../lib/editor/cuttingsKeeper";
import { plural } from "../../lib/plural";
import EmptyState from "../ui/EmptyState";
import { Typeahead } from "../ui/Typeahead";
import { ago } from "./ago";
import type { CuttingsState } from "./useCuttings";
import type { EditorSession } from "./useEditorSession";

const holds = (cutting: Cutting, query: string) => [cutting.preview, cutting.section, cutting.origin ?? "", ...cutting.blocks.map((block) => block.textContent)].some((text) => text.toLowerCase().includes(query));

/** What was cut from the draft (EditorRoom board, section 3): search it, put it back where it was or at the cursor, copy it, or delete it. */
export function CuttingsList({ session, cuttings }: { session: EditorSession; cuttings: CuttingsState }) {
  const { list, failed, retry, hasPlace, putBack, markdownOf, remove } = cuttings;
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const suggestions = useMemo(() => [...new Set(list.map((cutting) => cutting.section).filter(Boolean))].map((value) => ({ value, detail: "section" })), [list]);
  // A heading that is renamed or removed while the list is open changes where a cutting can go.
  useEditorState({ editor: session.editor, selector: ({ editor }) => editor?.state.doc ?? null });
  const query = search.trim().toLowerCase();
  const shown = query ? list.filter((cutting) => holds(cutting, query)) : list;
  const inMarkdown = session.layout.view === "markdown";

  const copy = async (cutting: Cutting) =>
    session.notify(
      (await copyText(markdownOf(cutting)))
        ? { icon: "check", tone: "var(--grn)", text: "Copied", detail: "as Markdown" }
        : { icon: "alert", tone: "var(--bad)", text: "Couldn't copy", detail: "the browser refused the clipboard" },
    );

  if (failed && list.length === 0)
    return (
      <EmptyState
        failed
        title="Cuttings didn't load"
        text="What you cut is safe on the server; it couldn't be fetched."
        action={
          <button type="button" className="k-btn xs" onClick={retry}>
            Try again
          </button>
        }
      />
    );
  if (list.length === 0) return <EmptyState title="Nothing cut yet" query="cuttings" text="Delete a paragraph and it waits here, in case you want it back." />;

  const selected = shown.find((cutting) => cutting.id === picked) ?? shown[0];
  return (
    <div className="ed-cuts">
      <Typeahead className="k-inp" placeholder="Search cuttings…" aria-label="Search cuttings" value={search} onChange={setSearch} items={suggestions} data-page-filter="" />
      {shown.length === 0 && (
        <EmptyState
          title="No cutting has those words"
          text="Try a word from the text you cut, or its section."
          action={
            <button type="button" className="k-btn xs" onClick={() => setSearch("")}>
              Clear the search
            </button>
          }
        />
      )}
      {shown.map((cutting) => {
        const on = cutting === selected;
        const place = hasPlace(cutting);
        const facts = [place ? (cutting.section ? `from ${cutting.section}` : "from the opening") : "the section is gone", cutting.origin, cutting.words > 0 ? plural(cutting.words, "word") : null, ago(cutting.cutAt / 1000)];
        return (
          <article key={cutting.id} className={`ed-cut${on ? " on" : ""}`} data-tile="editor-cutting">
            <button type="button" className="txt" aria-expanded={on} onClick={() => setPicked(cutting.id)}>
              <span>{cutting.preview}</span>
              <small>{facts.filter(Boolean).join(" · ")}</small>
            </button>
            {on && (
              <div className="k-ai-acts">
                {place && (
                  <button type="button" className="go" onClick={() => putBack(cutting)}>
                    Put back where it was
                  </button>
                )}
                <button type="button" className={place ? undefined : "go"} disabled={inMarkdown} data-tip={inMarkdown ? "The cursor is in the visual view" : undefined} onClick={() => putBack(cutting, true)}>
                  At the cursor
                </button>
                <button type="button" onClick={() => void copy(cutting)}>
                  Copy
                </button>
                <button type="button" onClick={() => remove(cutting)}>
                  Delete
                </button>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
