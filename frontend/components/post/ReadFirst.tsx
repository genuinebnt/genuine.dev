import Link from "next/link";
import type { Backlink } from "../../lib/api";
import type { PostLevel } from "../../lib/metadata";

/**
 * What to read before this post and how much it assumes (M176, board 26): the posts or wiki pages the author names as chips,
 * then the level. Drawn only when the author set either; the chips are the published ones the server resolved.
 */
export function ReadFirst({ readFirst, level }: { readFirst: Backlink[]; level: PostLevel | null }) {
  if (readFirst.length === 0 && !level) return null;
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
      {level && (
        <div className="rf-row">
          <span className="rf-k">Level</span>
          <span className="rf-k rf-level">{level}</span>
        </div>
      )}
    </div>
  );
}
