"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { classDiagram, lintMermaid, parseRustTypes, type MermaidLint } from "../../lib/editor/rustTypes";
import { plural } from "../../lib/plural";
import { useInsertAt } from "./useInsertAt";
import { ResultHead } from "./ResultHead";
import type { CodeContext, EditorSession } from "./useEditorSession";

/**
 * Types to diagram (board "Editor · tool results", Types to diagram): the Rust structs and enums in the code become a
 * class diagram by a hand parser, with no model, and Mermaid's own parser checks the source before it can be inserted.
 */
export function TypesDiagramCard({ session, code, onClose }: { session: EditorSession; code: CodeContext; onClose: () => void }) {
  const rust = code.language === null || /^(rust|rs)$/i.test(code.language);
  const parsed = useMemo(() => (rust ? parseRustTypes(code.source) : { types: [], notes: [] }), [rust, code.source]);
  const diagram = useMemo(() => (parsed.types.length ? classDiagram(parsed.types) : ""), [parsed]);
  const [lint, setLint] = useState<MermaidLint | "checking">("checking");

  useEffect(() => {
    if (!diagram) return;
    let current = true;
    void lintMermaid(diagram).then((result) => current && setLint(result));
    return () => {
      current = false;
    };
  }, [diagram]);

  const insertAfter = useInsertAt(session, code.after);
  const insert = () => {
    if (insertAfter(`:::mermaid\n${diagram}\n:::`)) onClose();
  };

  return (
    <div className="ag-cardx" role="group" aria-label="Types to diagram">
      <ResultHead title={`✦ Types to diagram${parsed.types.length ? ` · ${plural(parsed.types.length, "type")}` : ""}`} line={diagram ? "ready to insert" : "nothing to draw"} finished={!diagram}>
        {diagram && (
          <span className="tp" style={{ "--c": "var(--grn)" } as CSSProperties}>
            parsed, not guessed
          </span>
        )}
      </ResultHead>
      {!rust && <div className="issue">This reads Rust structs and enums; the block is {code.language}.</div>}
      {rust && !diagram && <div className="issue">No struct or enum found in {code.source.trim() ? "this code" : "the selection"}.</div>}
      {diagram && (
        <>
          <pre className="pv code">{diagram}</pre>
          <p className="sub" role="status">
            {lint === "checking" ? "Checking the diagram with Mermaid…" : lint.ok ? "Mermaid checked" : `Mermaid cannot read it: ${lint.message}`}
            {parsed.notes.length > 0 && ` · ${parsed.notes.join("; ")}`}
          </p>
        </>
      )}
      {!diagram && parsed.notes.length > 0 && <p className="sub">{parsed.notes.join("; ")}</p>}
      <div className="k-ai-acts">
        {diagram && (
          <button className="go" type="button" disabled={lint === "checking" || !lint.ok} onClick={insert}>
            Insert after the block
          </button>
        )}
      </div>
    </div>
  );
}
