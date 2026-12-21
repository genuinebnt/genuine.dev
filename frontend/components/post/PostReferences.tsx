import { KIND_COLOR, KIND_LABEL, referenceHost, youtubeVideoId, type Reference } from "../../lib/references";

/** The id of a reference's row, which its citation mark in the text links to. */
export const referenceRowId = (number: number) => `ref-${number}`;

/**
 * "Sources and further reading" after the body (board: Editor assistant, "Reader · citation mark"): the
 * references in the order the author gave, numbered, so a citation mark [n] in the text points at row n.
 * Each row opens on its own site in a new tab. Nothing is fetched from those sites, so a reader's visit is
 * not shared with them until they follow a link.
 */
export function PostReferences({ references }: { references: Reference[] }) {
  if (references.length === 0) return null;
  return (
    <section className="post-refs" id="references" aria-labelledby="references-h">
      <h5 id="references-h">Sources and further reading</h5>
      <ol>
        {references.map((reference, index) => (
          <li key={`${reference.url}-${index}`} id={referenceRowId(index + 1)} style={{ "--c": KIND_COLOR[reference.kind] } as React.CSSProperties}>
            <a href={reference.url} target="_blank" rel="noopener noreferrer">
              <span className="n" aria-hidden="true">
                {index + 1}
              </span>
              <b>{reference.title}</b>
              <small>
                {reference.kind === "video" && youtubeVideoId(reference.url) && <i aria-hidden="true" className="play" />}
                {KIND_LABEL[reference.kind]}
                <span>{[reference.author, referenceHost(reference.url)].filter(Boolean).join(" · ")}</span>
              </small>
              {reference.note && <em>{reference.note}</em>}
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}
