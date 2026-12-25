"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { failureReason } from "../../../lib/admin/client";
import {
  adminDismissFinding,
  adminScreens,
  briefFor,
  chipsFor,
  countFindings,
  evidenceLines,
  filterFindings,
  isContentFinding,
  meaning,
  newSinceLastRun,
  NO_FILTER,
  parseCell,
  saveBriefDraft,
  SEVERITY_TONE,
  SEVERITY_WORD,
  type Filter,
  type ScreenFinding,
  type ScreensOverview,
} from "../../../lib/admin/screens";
import ErrorNote from "../../ui/ErrorNote";
import LoadError from "../LoadError";
import { RowsWaiting } from "@/components/ui/Skeleton";

const VIEWS: { id: Filter["view"]; label: string }[] = [
  { id: "all", label: "All" },
  { id: "serious", label: "Serious" },
  { id: "fixed", label: "Fixed" },
  { id: "dismissed", label: "Not a bug" },
];

const whenText = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/**
 * Library → Screens (docs/redesign AgentScreens, board A10; plan §55): what the screenshot reviewer found, kept across runs. The
 * reviewer is `npm run review -- --upload`; this page does not look at pages itself. A fix is only ever a change brief, never a live change.
 */
export default function ScreensPage() {
  const router = useRouter();
  const [overview, setOverview] = useState<ScreensOverview | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>(NO_FILTER);
  const [picked, setPicked] = useState<string | null>(null);

  const load = useCallback(() => {
    adminScreens().then(
      (next) => {
        setOverview(next);
        setProblem(null);
      },
      (error) => setProblem(failureReason(error, "Could not load the findings.")),
    );
  }, []);
  useEffect(load, [load]);

  const findings = overview?.findings ?? [];
  const shown = filterFindings(findings, filter);
  const selected = shown.find((finding) => finding.cause === picked) ?? shown[0] ?? null;
  const counts = countFindings(findings);
  const fresh = newSinceLastRun(findings, overview?.last_run ?? null);
  const chips = chipsFor(findings);
  const set = (patch: Partial<Filter>) => setFilter((now) => ({ ...now, ...patch }));

  const prepare = (finding: ScreenFinding) => {
    saveBriefDraft(briefFor(finding));
    router.push("/admin/extend");
  };
  const dismiss = (finding: ScreenFinding, dismissed: boolean) =>
    adminDismissFinding(finding.cause, dismissed).then(load, (error) => setProblem(failureReason(error, "Could not save that.")));

  return (
    <div className="c-page">
      <div className="c-wrap">
        <div className="c-title">
          <div>
            <div className="ly-crumb">
              <span>Library</span>
              <i>/</i>
              <span>Screens</span>
            </div>
            <h1 className="c-h1">
              Screens, <em className="rgb">reviewed.</em>
            </h1>
          </div>
          <Link className="c-link" href="/admin/extend">
            Extend →
          </Link>
        </div>
        <p className="ab-note">
          Fixed checks read every screen at three widths in both themes, and each finding keeps what was measured. A fix is always a <b>change brief</b> you take to a pull request, never a live change.
        </p>

        <section className="ab-sec">
          <div className="ab-h">
            Last run <span>{overview && (overview.last_run ? whenText(overview.last_run.ran_at) : "nothing uploaded yet")}</span>
          </div>
          <div className="ab-tile">
            {problem && (overview ? <ErrorNote>{problem}</ErrorNote> : <LoadError title="The findings could not be loaded" reason={problem} onRetry={load} />)}
            {!overview && !problem && <RowsWaiting of="the findings" />}
            {overview && !overview.last_run && (
              <div className="ab-card">
                <span className="ab-k">No run yet</span>
                <p>
                  Run the reviewer against this site and send its report here: <span className="ab-m">PARITY_PASSPHRASE=… npm run review -- --upload</span> from <span className="ab-m">frontend/</span>. It is not scheduled; run it nightly from cron if you want a nightly list.
                </p>
              </div>
            )}
            {overview?.last_run && (
              <div className="ab-row">
                <span className="ab-chip">{overview.last_run.pages === 1 ? "1 page" : `${overview.last_run.pages} pages`}</span>
                <span className="ab-chip">{overview.last_run.widths.join(" · ")} px</span>
                <span className="ab-chip">{overview.last_run.themes.join(" · ")}</span>
                <span className="ab-chip">{overview.last_run.target}</span>
                {overview.last_run.skipped.length > 0 && <span className="ab-chip w">{overview.last_run.skipped.length} skipped</span>}
              </div>
            )}
            {overview?.last_run?.skipped.map((note) => (
              <small key={note}>{note}</small>
            ))}
          </div>
        </section>

        {overview?.last_run && (
          <>
            <section className="ab-sec">
              <div className="ab-h">
                By screen <span>open findings; pick a row to filter</span>
              </div>
              <div className="ab-tile">
                <div className="ab-st ab-scroll" style={{ padding: 0 }}>
                  <table className="ab-tbl">
                    <thead>
                      <tr>
                        <th>Screen</th>
                        <th>Serious</th>
                        <th>Minor</th>
                        <th>Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overview.screens.map((row) => (
                        <tr key={row.screen} className={filter.screen === row.screen ? "on" : ""}>
                          <td>
                            <button type="button" className="ab-link" aria-pressed={filter.screen === row.screen} onClick={() => set({ screen: filter.screen === row.screen ? null : row.screen })}>
                              {row.screen}
                            </button>
                          </td>
                          <td>{row.error}</td>
                          <td>{row.warn}</td>
                          <td>{row.info}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {fresh.length > 0 && (
              <section className="ab-sec">
                <div className="ab-h">
                  New since the last run <span>first found in it</span>
                </div>
                <div className="ab-list">
                  {fresh.map((finding) => (
                    <div key={finding.cause}>
                      <span className={`ab-chip ${SEVERITY_TONE[finding.severity]}`}>{SEVERITY_WORD[finding.severity]}</span>
                      <span>{finding.message}</span>
                      <button type="button" className="ab-btn ghost sm r" onClick={() => setPicked(finding.cause)}>
                        Open
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="ab-sec">
              <div className="ab-h">
                Findings <span>one row per root cause</span>
              </div>
              <div className="ab-st">
                <div className="ab-btns">
                  <div className="k-seg" role="radiogroup" aria-label="Which findings">
                    {VIEWS.map((view) => {
                      const count = view.id === "all" ? counts.open : view.id === "serious" ? counts.serious : view.id === "fixed" ? counts.fixed : counts.dismissed;
                      return (
                        <button key={view.id} type="button" role="radio" aria-checked={filter.view === view.id} className={filter.view === view.id ? "on" : ""} onClick={() => set({ view: view.id })}>
                          {view.label} {count}
                        </button>
                      );
                    })}
                  </div>
                  <div className="k-seg" role="radiogroup" aria-label="Width">
                    {chips.widths.map((width) => (
                      <button key={width} type="button" role="radio" aria-checked={filter.width === width} className={filter.width === width ? "on" : ""} onClick={() => set({ width: filter.width === width ? null : width })}>
                        {width}
                      </button>
                    ))}
                  </div>
                  <div className="k-seg" role="radiogroup" aria-label="Theme">
                    {chips.themes.map((theme) => (
                      <button key={theme} type="button" role="radio" aria-checked={filter.theme === theme} className={filter.theme === theme ? "on" : ""} onClick={() => set({ theme: filter.theme === theme ? null : theme })}>
                        {theme}
                      </button>
                    ))}
                  </div>
                  {filter.screen && (
                    <button type="button" className="ab-btn ghost sm" onClick={() => set({ screen: null })}>
                      {filter.screen} ✕
                    </button>
                  )}
                </div>
                {shown.length === 0 ? (
                  <div className="ab-card">
                    <span className="ab-k">Nothing here</span>
                    <p>{findings.length === 0 ? "The last run found nothing." : "No finding matches these filters."}</p>
                  </div>
                ) : (
                  <div className="ab-g ab-g21">
                    <div className="ab-list">
                      {shown.map((finding) => (
                        <div key={finding.cause} className={selected?.cause === finding.cause ? "on" : ""}>
                          <span className={`ab-chip ${SEVERITY_TONE[finding.severity]}`}>{SEVERITY_WORD[finding.severity]}</span>
                          <button type="button" className="ab-link" aria-pressed={selected?.cause === finding.cause} onClick={() => setPicked(finding.cause)}>
                            {finding.message}
                          </button>
                          <span className="ab-m r">{finding.cells.length}×</span>
                        </div>
                      ))}
                    </div>
                    {selected && (
                      <div className="ab-tile">
                        <div className="ab-row">
                          <b>{selected.message}</b>
                          <span className={`ab-chip r ${SEVERITY_TONE[selected.severity]}`}>{SEVERITY_WORD[selected.severity]}</span>
                        </div>
                        <div className="ab-card">
                          <span className="ab-k">Evidence</span>
                          <p>
                            Found by the <span className="ab-m">{selected.detector}</span> check at <span className="ab-m">{selected.selector ?? "the page"}</span>.
                          </p>
                          {evidenceLines(selected).length > 0 && (
                            <div className="ab-list">
                              {evidenceLines(selected).map((line) => (
                                <div key={line} className="ab-m">
                                  {line}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="ab-card">
                          <span className="ab-k">What it means</span>
                          <p>{meaning(selected.detector)}</p>
                        </div>
                        <div className="ab-card">
                          <span className="ab-k">Seen on</span>
                          <div className="ab-chips">
                            {selected.cells.slice(0, 12).map((cell) => {
                              const parts = parseCell(cell);
                              return (
                                <span key={cell} className="ab-chip">
                                  {parts.screen}
                                  {parts.width !== null ? ` · ${parts.width}` : ""}
                                  {parts.theme ? ` · ${parts.theme}` : ""}
                                </span>
                              );
                            })}
                            {selected.cells.length > 12 && <span className="ab-m">and {selected.cells.length - 12} more</span>}
                          </div>
                        </div>
                        <div className="ab-btns">
                          {isContentFinding(selected) ? (
                            <small>This is a content problem. Fix it in the editor; no change brief is needed.</small>
                          ) : (
                            <button type="button" className="ab-btn pri sm" onClick={() => prepare(selected)}>
                              Prepare a fix
                            </button>
                          )}
                          {selected.status === "open" && (
                            <button type="button" className="ab-btn ghost sm" onClick={() => dismiss(selected, true)}>
                              Not a bug
                            </button>
                          )}
                          {selected.status === "not_a_bug" && (
                            <button type="button" className="ab-btn ghost sm" onClick={() => dismiss(selected, false)}>
                              Open again
                            </button>
                          )}
                        </div>
                        <small>&ldquo;Prepare a fix&rdquo; fills the change brief on Extend; you check it and prepare the pull request there. A run that no longer finds this marks it fixed.</small>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
