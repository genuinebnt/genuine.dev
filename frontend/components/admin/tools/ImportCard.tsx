"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import {
  IMPORT_MAX_BYTES,
  importDraft,
  importKindOf,
  importSummary,
  type ImportResult,
  type ImportSource,
} from "../../../lib/admin/authorTools";
import { failureReason } from "../../../lib/admin/client";
import ErrorNote from "../../ui/ErrorNote";

type FileKind = "notebook" | "markdown";

const ACCEPT: Record<FileKind, string> = { notebook: ".ipynb", markdown: ".md,.markdown,.mdx" };
const SOURCE_LABEL: Record<ImportSource["kind"], string> = { gist: "gist", notebook: "notebook", markdown: "Markdown file" };

interface Imported {
  label: string;
  name: string;
  result: ImportResult;
}

/**
 * Import: start a draft from a gist, a notebook or a Markdown file. Files are read
 * here and sent as text; the server turns each into the site's Markdown and saves a
 * new draft, which the toast links to.
 */
export default function ImportCard({ onImported }: { onImported: () => void }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [fileKind, setFileKind] = useState<FileKind>("notebook");
  const [gistOpen, setGistOpen] = useState(false);
  const [gistUrl, setGistUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imported, setImported] = useState<Imported | null>(null);

  const [dropping, setDropping] = useState(false);

  const run = async (source: ImportSource, name: string) => {
    setBusy(true);
    setError(null);
    try {
      const result = await importDraft(source);
      setImported({ label: SOURCE_LABEL[source.kind], name, result });
      onImported();
    } catch (err) {
      setError(failureReason(err, "The import failed."));
    } finally {
      setBusy(false);
    }
  };

  const chooseFile = (kind: FileKind) => {
    setGistOpen(false);
    setFileKind(kind);
    // The accept list must change before the picker opens, so wait for the render.
    requestAnimationFrame(() => fileInput.current?.click());
  };

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    const kind = importKindOf(file.name);
    if (!kind) {
      setError(`${file.name} is not a notebook (.ipynb) or Markdown (.md) file.`);
      return;
    }
    if (file.size > IMPORT_MAX_BYTES) {
      setError(`${file.name} is larger than 15 MB.`);
      return;
    }
    await run({ kind, name: file.name, content: await file.text() }, file.name);
  };

  const importGist = () => {
    const url = gistUrl.trim();
    if (url) void run({ kind: "gist", url }, url);
  };

  return (
    <section className="w2">
      <div className="k-eyebrow" style={{ "--c": "var(--fnc)" } as CSSProperties}>
        <span className="dot" />
        Import
      </div>
      <h3>Start a draft from something you already wrote.</h3>
      <div
        className={`at-imp${dropping ? " drag" : ""}`}
        onDragOver={(e) => {
          if (busy) return;
          e.preventDefault();
          setDropping(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDropping(false);
          if (!busy) void readFile(e.dataTransfer.files[0]);
        }}
      >
        <button type="button" disabled={busy} aria-expanded={gistOpen} onClick={() => setGistOpen((open) => !open)}>
          <b>GitHub gist</b>
          <small>Code files become code blocks with filenames.</small>
        </button>
        <button type="button" disabled={busy} onClick={() => chooseFile("notebook")}>
          <b>Jupyter or Rust notebook</b>
          <small>Cells become code blocks; outputs become figures.</small>
        </button>
        <button type="button" disabled={busy} onClick={() => chooseFile("markdown")}>
          <b>Markdown file</b>
          <small>Directives convert to blocks; frontmatter fills the document panel.</small>
        </button>
      </div>
      <input
        ref={fileInput}
        type="file"
        hidden
        accept={ACCEPT[fileKind]}
        onChange={(e) => {
          void readFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {gistOpen && (
        <form
          className="k-fld"
          onSubmit={(e) => {
            e.preventDefault();
            importGist();
          }}
        >
          <label htmlFor="at-gist">Gist address</label>
          <div className="k-inpw" style={{ "--pr": "96px" } as CSSProperties}>
            <input {...fieldProps("url")}
              id="at-gist"
              className="k-inp mono"
              placeholder="gist.github.com/you/1f2e3d…"
              value={gistUrl}
              autoFocus
              onChange={(e) => setGistUrl(e.target.value)}
            />
            <span className="suf">
              <button className="k-btn xs" type="submit" disabled={busy || !gistUrl.trim()}>
                {busy ? "Importing…" : "Import"}
              </button>
            </span>
          </div>
        </form>
      )}

      {busy && !gistOpen && <p className="k-help">Importing…</p>}
      {error && (
        <ErrorNote>
          {error}
        </ErrorNote>
      )}
      {imported && (
        <div className="k-toast at-toast" role="status" style={{ "--c": "var(--fnc)" } as CSSProperties}>
          <span className="ic">⇣</span>
          <span>
            Imported {imported.label} &ldquo;{imported.result.title || imported.name}&rdquo; → {importSummary(imported.result)}
            <small>new draft in Library · Drafts</small>
          </span>
          <Link className="act" href={`/admin/edit/${imported.result.slug}`}>
            Open
          </Link>
        </div>
      )}
    </section>
  );
}
