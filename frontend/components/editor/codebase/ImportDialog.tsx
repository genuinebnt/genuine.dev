"use client";

import { useRef, useState, type DragEvent } from "react";
import type { ProjectCommand } from "../../../lib/codeProject/commands";
import { analyse, readPicked, type Analysis } from "../../../lib/codeProject/importAnalyse";
import { clashingPaths, importCommands, titleFromSource, type Conflicts } from "../../../lib/codeProject/importPlan";
import { budgetOf } from "../../../lib/codeProject/importScan";
import { sourceFromGithub } from "../../../lib/codeProject/importRepo";
import { sourceFromDirectoryInput, sourceFromDrop, sourceFromZip, type ImportSource } from "../../../lib/codeProject/importRead";
import { MAX_BYTES, MAX_FILES, type CodeProject } from "../../../lib/codeProject/model";
import { Checkbox } from "../../ui/Checkbox";
import { Select } from "../../ui/Select";
import { Dialog } from "../Dialogs";

interface ImportDialogProps {
  project: CodeProject;
  /** A folder or zip already dropped on the explorer and read; the dialog opens at its review. */
  initial?: { source: ImportSource; analysis: Analysis } | null;
  onClose: () => void;
  /** Applies the commands as one undo step; says whether they all applied. */
  onImport: (commands: readonly ProjectCommand[], notes: readonly string[]) => boolean;
}

const size = (bytes: number) => (bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`);

/**
 * "Import a project" (board "Authoring · bring a VS Code project in"): drop a folder, a zip or a
 * `.code-workspace`, see what was found and what was left out and why, tick what to keep. The files are
 * read in the browser; nothing is uploaded, and only the ticked files end up in the post's Markdown.
 */
export function ImportDialog({ project, initial, onClose, onImport }: ImportDialogProps) {
  const [source, setSource] = useState<ImportSource | null>(initial?.source ?? null);
  const [analysis, setAnalysis] = useState<Analysis | null>(initial?.analysis ?? null);
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set(initial?.analysis.scan.found.filter((f) => f.ticked).map((f) => f.path)));
  const [conflicts, setConflicts] = useState<Conflicts>("rename");
  const [useEntry, setUseEntry] = useState(true);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [address, setAddress] = useState("");
  const folderInput = useRef<HTMLInputElement>(null);
  const zipInput = useRef<HTMLInputElement>(null);
  const latest = useRef(0);

  const open = async (next: ImportSource | null, root: string | null = null) => {
    const turn = ++latest.current;
    if (!next || next.files.length === 0) {
      setError("Nothing to read there. Drop a folder, a .zip or a .code-workspace.");
      setBusy(false);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await analyse(next, root);
      if (turn !== latest.current) return;
      setSource(next);
      setAnalysis(result);
      setPicked(new Set(result.scan.found.filter((f) => f.ticked).map((f) => f.path)));
    } catch (e) {
      if (turn === latest.current) setError(e instanceof Error ? e.message : "That could not be read.");
    } finally {
      if (turn === latest.current) setBusy(false);
    }
  };

  const readRepo = async () => {
    const wanted = address.trim();
    if (!wanted || busy) return;
    const turn = latest.current + 1;
    setBusy(true);
    setError(null);
    try {
      const next = await sourceFromGithub(wanted);
      if (turn === latest.current + 1) await open(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The repository could not be read.");
      setBusy(false);
    }
  };

  const back = () => {
    latest.current++;
    setSource(null);
    setAnalysis(null);
  };

  const onDrop = async (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    setBusy(true);
    try {
      await open(await sourceFromDrop(event.dataTransfer));
    } catch (e) {
      setError(e instanceof Error ? e.message : "That could not be read.");
      setBusy(false);
    }
  };

  const budget = analysis ? budgetOf(analysis.scan.found, picked) : null;
  const clashes = analysis ? clashingPaths(project, [...picked]) : [];
  const detected = analysis?.detected ?? null;
  const entryLands = !!detected?.entry && picked.has(detected.entry) && project.entry === null;

  const run = async () => {
    if (!analysis || !source || !budget || budget.over || picked.size === 0) return;
    setBusy(true);
    try {
      const { texts, binary } = await readPicked(analysis.files, picked);
      const commands = importCommands(project, texts, { conflicts, entry: useEntry && entryLands ? (detected?.entry ?? null) : null, title: titleFromSource(source.name) });
      const notes = binary.length > 0 ? [`${binary.length} file${binary.length === 1 ? " was" : "s were"} binary and left out`] : [];
      if (onImport(commands, notes)) onClose();
      else setError("The project would not hold these files. Untick some and try again.");
    } catch {
      setError("A file could not be read. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={source?.name || "Import a project"}
      aside={<span className="cpe-imp-step">step {analysis ? 2 : 1} of 2</span>}
      onClose={onClose}
      footer={
        analysis && budget ? (
          <>
            <span className="cpe-imp-cap">Adds to the project; names that clash are asked about.</span>
            <button type="button" className="k-btn ghost" onClick={back}>Back</button>
            <button type="button" className="k-btn" disabled={busy || picked.size === 0} aria-disabled={budget.over} onClick={run}>
              {budget.over ? "Choose which to keep" : `Import ${picked.size} file${picked.size === 1 ? "" : "s"}`}
            </button>
          </>
        ) : (
          <>
            <span className="cpe-imp-cap">Up to {MAX_FILES} files and {MAX_BYTES / 1024} KB are kept.</span>
            <button type="button" className="k-btn ghost" onClick={onClose}>Cancel</button>
          </>
        )
      }
    >
      {!analysis ? (
        <>
        <div
          className={`cpe-imp-zone${over ? " over" : ""}`}
          onDragOver={(event) => { event.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={onDrop}
        >
          <b>{busy ? "Reading…" : "Drop a folder or .zip here"}</b>
          <span>Works with any VS Code folder, a <code>.code-workspace</code> file, or a zip of either</span>
          <div className="btns">
            <button type="button" className="k-btn xs" disabled={busy} onClick={() => folderInput.current?.click()}>Choose folder…</button>
            <button type="button" className="k-btn xs" disabled={busy} onClick={() => zipInput.current?.click()}>Choose .zip…</button>
          </div>
          <input
            ref={folderInput}
            type="file"
            hidden
            accept="*/*"
            multiple
            {...{ webkitdirectory: "" }}
            onChange={(event) => {
              const files = event.target.files;
              if (files && files.length > 0) void open(sourceFromDirectoryInput(files));
              event.target.value = "";
            }}
          />
          <input
            ref={zipInput}
            type="file"
            hidden
            accept=".zip,application/zip"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void sourceFromZip(file).then(open, (e: unknown) => setError(e instanceof Error ? e.message : "That zip could not be read."));
              event.target.value = "";
            }}
          />
        </div>
        <form
          className="cpe-imp-from"
          onSubmit={(event) => {
            event.preventDefault();
            void readRepo();
          }}
        >
          <label htmlFor="cpe-imp-repo">Or from a public GitHub repository</label>
          <div className="row">
            <input
              id="cpe-imp-repo"
              className="k-inp"
              type="text"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              placeholder="github.com/owner/repo, optionally with /tree/branch/folder"
              value={address}
              disabled={busy}
              onChange={(event) => setAddress(event.target.value)}
            />
            <button type="submit" className="k-btn xs" disabled={busy || address.trim() === ""}>Read</button>
          </div>
          <span className="cap">Fetched through the server from GitHub; public repositories only, no sign-in.</span>
        </form>
        </>
      ) : (
        <div className="cpe-imp-review">
          <div className="cpe-imp-detect" aria-label="What was found">
            {analysis.workspace && (
              <div className="r">
                <i>✓</i>
                <span>The workspace has {analysis.workspace.length} folder{analysis.workspace.length === 1 ? "" : "s"}. Importing <b>{analysis.workspace.find((w) => w.path === analysis.root)?.name ?? analysis.root}</b>.</span>
                {analysis.workspace.length > 1 && (
                  <Select
                    ariaLabel="Workspace folder to import"
                    mono
                    value={analysis.root}
                    options={analysis.workspace.map((w) => ({ value: w.path, label: w.name }))}
                    onChange={(root) => source && void open(source, root)}
                  />
                )}
              </div>
            )}
            {detected && (
              <div className="r">
                <i>✓</i>
                <span>
                  <b>{detected.language}</b> from <code>{detected.via}</code>.
                  {detected.entry ? <> Entry <b>{detected.entry}</b>{detected.confirmedBy ? <>, confirmed by <code>{detected.confirmedBy}</code></> : " (a guess)"}.</> : " No entry file found."}
                </span>
                {entryLands && <Checkbox checked={useEntry} onChange={setUseEntry}>Mark as entry</Checkbox>}
              </div>
            )}
            {analysis.scan.skipped.some((s) => s.label === ".vscode") && (
              <div className="r"><i className="n">–</i><span><code>.vscode</code> is not imported: it holds your editor setup and machine paths.</span></div>
            )}
            {analysis.scan.skipped.some((s) => s.label === ".env") && (
              <div className="r"><i className="w">!</i><span><code>.env</code> files were skipped: they may hold secrets. Nothing is read from them.</span></div>
            )}
          </div>

          <div>
            <div className="cpe-imp-lab">Found · {analysis.scan.found.length} file{analysis.scan.found.length === 1 ? "" : "s"}, {picked.size} ticked</div>
            <div className="cpe-imp-files" role="group" aria-label="Files to import">
              {analysis.scan.found.length === 0 && <div className="none">No source files were found.</div>}
              {analysis.scan.found.map((f) => (
                <div key={f.path} className={`f${picked.has(f.path) ? "" : " off"}`}>
                  <Checkbox
                    checked={picked.has(f.path)}
                    onChange={(on) => setPicked((was) => { const next = new Set(was); if (on) next.add(f.path); else next.delete(f.path); return next; })}
                  >
                    <b>{f.path}</b>
                  </Checkbox>
                  <small>{size(f.size)}</small>
                </div>
              ))}
            </div>
          </div>

          {analysis.scan.skipped.length > 0 && (
            <div>
              <div className="cpe-imp-lab">Left out · {analysis.scan.skippedTotal} item{analysis.scan.skippedTotal === 1 ? "" : "s"}</div>
              <div className="cpe-imp-skip">
                {analysis.scan.skipped.map((s) => (
                  <span key={s.label} className="chip">{s.label} <em>{s.folder && s.count === 1 ? "folder" : s.count}</em></span>
                ))}
              </div>
            </div>
          )}

          {clashes.length > 0 && (
            <div className="cpe-imp-clash" role="radiogroup" aria-label="When a name is already in the project">
              <span>{clashes.length} already {clashes.length === 1 ? "exists" : "exist"} here:</span>
              {(["rename", "replace", "skip"] as const).map((mode) => (
                <button key={mode} type="button" role="radio" aria-checked={conflicts === mode} className={conflicts === mode ? "on" : undefined} onClick={() => setConflicts(mode)}>
                  {mode === "rename" ? "Keep both" : mode === "replace" ? "Replace" : "Skip"}
                </button>
              ))}
            </div>
          )}

          {budget && (
            <div className="cpe-imp-meter">
              <div className="bar" role="meter" aria-label="Space used" aria-valuemin={0} aria-valuemax={MAX_BYTES} aria-valuenow={budget.bytes}>
                <u className={budget.over ? "over" : undefined} style={{ inlineSize: `${Math.min(100, (budget.bytes / MAX_BYTES) * 100)}%` }} />
              </div>
              <div className="t"><span className={budget.files > MAX_FILES ? "bad" : undefined}>{budget.files} of {MAX_FILES} files</span><span className={budget.bytes > MAX_BYTES ? "bad" : undefined}>{size(budget.bytes)} of {MAX_BYTES / 1024} KB</span></div>
            </div>
          )}
        </div>
      )}
      {error && <span className="k-help err" role="alert">{error}</span>}
    </Dialog>
  );
}
