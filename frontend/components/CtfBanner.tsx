import type { CtfMeta } from "../lib/metadata";

function formatSolvedAt(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/**
 * Challenge card for a CTF write-up: the facts a reader wants before the prose —
 * which event, what category, how hard. Difficulty carries its own colour so the
 * rung reads at a glance without an icon.
 */
export function CtfBanner({ ctf }: { ctf: CtfMeta }) {
  const solved = ctf.solvedAt ? formatSolvedAt(ctf.solvedAt) : null;

  return (
    <div className="ctf-banner">
      <div className="ctf-banner-head">
        <span className="ctf-banner-label">Write-up</span>
        <span className="ctf-banner-event">{ctf.event}</span>
        {ctf.platform && <span className="ctf-banner-platform">{ctf.platform}</span>}
      </div>
      <div className="ctf-pills">
        <span className="ctf-pill">
          <span className="ctf-pill-k">category</span>
          {ctf.category}
        </span>
        {ctf.difficulty && (
          <span className={`ctf-pill ctf-diff ctf-diff-${ctf.difficulty}`}>
            <span className="ctf-pill-k">difficulty</span>
            {ctf.difficulty}
          </span>
        )}
        {ctf.points !== undefined && (
          <span className="ctf-pill">
            <span className="ctf-pill-k">points</span>
            {ctf.points.toLocaleString()}
          </span>
        )}
        {solved && (
          <span className="ctf-pill">
            <span className="ctf-pill-k">solved</span>
            {solved}
          </span>
        )}
      </div>
    </div>
  );
}
