"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useRef, useState } from "react";
import type { ProjectCommand } from "../../../lib/codeProject/commands";
import type { CodeProject } from "../../../lib/codeProject/model";
import { applyReplacements, previewReplacements, replacementProblem, type Replacement } from "../../../lib/codeProject/replace";
import { DEFAULT_SEARCH, MAX_HITS, searchProject, type SearchOptions } from "../../../lib/codeProject/search";

interface ReplacePanelProps {
  project: CodeProject;
  onClose: () => void;
  onOpenFile: (path: string) => void;
  /** Applies the commands as one undo step; says whether they all applied. */
  onApply: (commands: readonly ProjectCommand[], count: number, files: number) => boolean;
}

/** The previews grouped by file, in the order the files first appear. */
function groupByFile(previews: readonly Replacement[]): { file: string; items: Replacement[] }[] {
  const groups: { file: string; items: Replacement[] }[] = [];
  for (const preview of previews) {
    const last = groups[groups.length - 1];
    if (last && last.file === preview.hit.file) last.items.push(preview);
    else groups.push({ file: preview.hit.file, items: [preview] });
  }
  return groups;
}

const hitKey = (file: string, line: number, start: number) => `${file}:${line}:${start}`;

/**
 * Find and replace across the project (board "Find and replace in the project"): the reader's find panel
 * with a second field, a checkbox per hit and the change drawn in place. Applying is one command list,
 * so one undo step, and the steps follow as for any edit because a replacement stays on its line.
 */
export function ReplacePanel({ project, onClose, onOpenFile, onApply }: ReplacePanelProps) {
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [options, setOptions] = useState<SearchOptions>(DEFAULT_SEARCH);
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const queryRef = useRef<HTMLInputElement>(null);

  useEffect(() => queryRef.current?.focus(), []);

  // Closing hands the keyboard back to where it was (the code area), so the next shortcut still reaches the block.
  useEffect(() => {
    const before = document.activeElement;
    const block = before?.closest(".cpe");
    return () => {
      // The file may have changed meanwhile (a new file opens), so the code area is looked up again.
      requestAnimationFrame(() => {
        if (before instanceof HTMLElement && before.isConnected) before.focus();
        else block?.querySelector<HTMLElement>(".cpe-ta")?.focus();
      });
    };
  }, []);

  const files = project.files.map((f) => ({ path: f.path, text: f.code }));
  const result = searchProject(files, query, options);
  const previews = previewReplacements(result.hits, query, options, replacement);
  const problem = replacementProblem(replacement);
  const chosen = previews.filter((r) => !skipped.has(hitKey(r.hit.file, r.hit.line, r.hit.start)));
  const everySelected = chosen.length === previews.length;
  const fileCount = new Set(previews.map((r) => r.hit.file)).size;

  const toggle = (key: string) => setSkipped((was) => { const next = new Set(was); if (!next.delete(key)) next.add(key); return next; });
  // The same line and column can be a different match under other options, so an unticked hit does not carry over.
  const flip = (name: keyof SearchOptions) => {
    setOptions((was) => ({ ...was, [name]: !was[name] }));
    setSkipped(new Set());
  };

  const apply = () => {
    if (chosen.length === 0 || problem) return;
    const commands: ProjectCommand[] = applyReplacements(files, chosen).map(({ path, text }) => ({ type: "setFileText", path, text }));
    const touched = commands.length;
    if (onApply(commands, chosen.length, touched)) {
      setSkipped(new Set());
      queryRef.current?.focus();
    }
  };

  const count =
    query === "" ? "" : result.error ? "" : previews.length === 0 ? "no results" : `${result.truncated ? `first ${MAX_HITS}` : previews.length} hit${previews.length === 1 ? "" : "s"} in ${fileCount} file${fileCount === 1 ? "" : "s"}`;

  return (
    <div
      className="cp-findp cpe-rep"
      role="search"
      aria-label="Find and replace in project"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        } else if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          apply();
        }
      }}
    >
      <div className="fbar">
        <b>Replace</b>
        <span className="n">{count}</span>
        <button type="button" className="ib on" aria-label="Close replace" data-tip="Close (Esc)" onClick={onClose}>×</button>
      </div>
      <div className="sin">
        <input {...fieldProps("search")} ref={queryRef} value={query} onChange={(e) => { setQuery(e.target.value); setSkipped(new Set()); }} placeholder="Find" aria-label="Find" />
        <span className="tg">
          <button type="button" aria-pressed={options.caseSensitive} aria-label="Match case" data-tip="Match case" className={options.caseSensitive ? "on" : undefined} onClick={() => flip("caseSensitive")}>Aa</button>
          <button type="button" aria-pressed={options.wholeWord} aria-label="Whole word" data-tip="Whole word" className={options.wholeWord ? "on" : undefined} onClick={() => flip("wholeWord")}>ab</button>
          <button type="button" aria-pressed={options.regex} aria-label="Regular expression" data-tip="Regular expression" className={options.regex ? "on" : undefined} onClick={() => flip("regex")}>.*</button>
        </span>
      </div>
      <div className="sin">
        <input {...fieldProps("code")} value={replacement} onChange={(e) => setReplacement(e.target.value)} placeholder="Replace with" aria-label="Replace with" />
      </div>
      {problem && <div className="none" role="alert">{problem}</div>}
      <div className="cpe-rep-go">
        <button type="button" className="k-btn xs" disabled={chosen.length === 0 || !!problem} onClick={apply}>
          {everySelected ? "Replace all" : `Replace ${chosen.length} selected`}
        </button>
        {previews.length > 0 && (
          <button type="button" className="k-btn xs ghost" onClick={() => setSkipped(everySelected ? new Set(previews.map((r) => hitKey(r.hit.file, r.hit.line, r.hit.start))) : new Set())}>
            {everySelected ? "Select none" : "Select all"}
          </button>
        )}
      </div>
      <div className="res">
        {result.error && <div className="none">Not a valid expression: {result.error}</div>}
        {query !== "" && !result.error && previews.length === 0 && <div className="none">Nothing matches “{query}”</div>}
        {groupByFile(previews).map((group) => (
          <div key={group.file} role="group" aria-label={group.file}>
            <button type="button" className="f" onClick={() => onOpenFile(group.file)}>
              <span className="nm">{group.file}</span>
              <small>{group.items.length}</small>
            </button>
            {group.items.map((preview) => {
              const hit = preview.hit;
              const key = hitKey(hit.file, hit.line, hit.start);
              const on = !skipped.has(key);
              const lead = hit.text.length - hit.text.trimStart().length;
              const from = Math.max(lead, hit.start - 24);
              return (
                <button key={key} type="button" role="checkbox" aria-checked={on} className="hit" aria-label={`Replace on line ${hit.line} of ${hit.file}`} onClick={() => toggle(key)}>
                  <span className="ck" aria-hidden="true">{on ? "✓" : ""}</span>
                  <span className="tx">
                    {from > lead ? "…" : ""}
                    {hit.text.slice(from, hit.start)}
                    <del>{hit.text.slice(hit.start, hit.end)}</del>
                    {on && <ins>{preview.with}</ins>}
                    {hit.text.slice(hit.end, hit.end + 60)}
                    <small>{hit.file} · {hit.line}</small>
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
