import Link from "next/link";
import type { Backlink } from "../../lib/api";
import { MATURITY_GLYPH, type PostMaturity } from "../../lib/maturity";
import type { PostLevel } from "../../lib/metadata";

/**
 * What to read before this post and how much it assumes (M176, board 26): the posts or wiki pages the author names as chips,
 * then the level and how settled the post is (seedling, budding, evergreen). Drawn only when the author set any; the chips are the published ones the server resolved.
 */
export function ReadFirst({ readFirst, level, maturity }: { readFirst: Backlink[]; level: PostLevel | null; maturity: PostMaturity | null }) {
  if (readFirst.length === 0 && !level && !maturity) return null;
  return (
    <div className="rf">
      {readFirst.length > 0 && (
        <div className="rf-row">
          <span className="rf-k">Read first</span>
          {readFirst.map((doc) => (
            <Link key={doc.slug} className="rf-chip" href={doc.href}>
              {doc.title}
              {doc.kind === "wiki" && <small>wiki</small>}
            </Link>
          ))}
        </div>
      )}
      {maturity && (
        <div className="rf-row">
          <span className="rf-k">Maturity</span>
          <span className="rf-k rf-level" data-maturity={maturity}>
            <span aria-hidden="true">{MATURITY_GLYPH[maturity]}</span> {maturity}
          </span>
        </div>
      )}
      {level && (
        <div className="rf-row">
          <span className="rf-k">Level</span>
          <span className="rf-k rf-level">{level}</span>
        </div>
      )}
    </div>
  );
}
