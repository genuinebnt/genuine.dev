"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { adminLookupReferences } from "../../lib/admin/client";
import type { LookupAnswer } from "../../lib/referenceLookup";
import { importedPackages, lookupFor, stampRows, stampSentence } from "../../lib/editor/versionStamp";
import { plural } from "../../lib/plural";
import { useInsertAt } from "./useInsertAt";
import { ResultHead } from "./ResultHead";
import type { CodeContext, EditorSession } from "./useEditorSession";

/**
 * Version stamp (board "Editor · tool results", Version stamp): the packages the code imports are found by rule and
 * their newest releases read from crates.io or npm, so the line says only what was looked up. A package with no version
 * found is named in the card and left out of the line.
 */
export function VersionStampCard({ session, code, onClose }: { session: EditorSession; code: CodeContext; onClose: () => void }) {
  const packages = useMemo(() => importedPackages(code.source, code.language), [code]);
  const [answers, setAnswers] = useState<(LookupAnswer | "asking" | undefined)[]>(() => packages.map(() => "asking"));
  const [failed, setFailed] = useState(false);
  const insertAfter = useInsertAt(session, code.after);

  useEffect(() => {
    if (packages.length === 0) return;
    let current = true;
    setAnswers(packages.map(() => "asking"));
    adminLookupReferences(packages.map(lookupFor)).then(
      (found) => current && setAnswers(packages.map((_, index) => found.find((answer) => answer.key === `pkg-${index}`))),
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [packages]);

  const rows = stampRows(packages, answers);
  const sentence = stampSentence(rows);
  const asking = rows.some((row) => row.status === "asking");
  const left = rows.filter((row) => row.status === "no-version");

  const insert = () => {
    if (insertAfter(sentence)) onClose();
  };

  return (
    <div className="ag-cardx" role="group" aria-label="Version stamp">
      <ResultHead title="✦ Version stamp" line={sentence ? "ready to insert" : packages.length > 0 && !failed && asking ? "looking up" : "nothing to stamp"} finished={packages.length === 0 || failed}>
        {sentence && (
          <span className="tp" style={{ "--c": "var(--grn)" } as CSSProperties}>
            from the imports
          </span>
        )}
      </ResultHead>
      {packages.length === 0 && <p className="sub">No packages found: this reads the imports of Rust (crates.io) and TypeScript or JavaScript (npm) code.</p>}
      {failed && <div className="issue">The package index did not answer. Nothing was changed.</div>}
      {packages.length > 0 && !failed && asking && (
        <>
          <div className="bar" aria-hidden="true">
            <u />
          </div>
          <p className="sub" role="status">
            Looking up {plural(packages.length, "package")}
          </p>
        </>
      )}
      {sentence && !asking && (
        <>
          <div className="ea-q">{sentence}</div>
          <p className="sub">
            These are the newest releases the index lists today: change the line if you built with older ones.
            {left.length > 0 && ` No version was found for ${left.map((row) => row.package.name).join(", ")}, so ${left.length === 1 ? "it is" : "they are"} left out.`}
            {" "}The language&rsquo;s own version is not in the code: add it by hand.
          </p>
        </>
      )}
      {!sentence && !asking && !failed && packages.length > 0 && <div className="issue">No version was found for {packages.map((entry) => entry.name).join(", ")}.</div>}
      <div className="k-ai-acts">
        {sentence && !asking && (
          <button className="go" type="button" onClick={insert}>
            Insert after the block
          </button>
        )}
      </div>
    </div>
  );
}
