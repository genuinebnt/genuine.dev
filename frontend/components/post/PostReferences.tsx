import { KIND_COLOR, KIND_LABEL, referenceHost, youtubeVideoId, type Reference } from "../../lib/references";

/**
 * "References" after the body: the papers, blogs, articles and videos the post draws on, in the order
 * the author gave. Each opens on its own site in a new tab. Nothing is fetched from those sites, so a
 * reader's visit is not shared with them until they follow a link.
 */
export function PostReferences({ references }: { references: Reference[] }) {
  if (references.length === 0) return null;
  return (
    <section className="post-refs" id="references" aria-labelledby="references-h">
      <h5 id="references-h">References</h5>
      <ul>
        {references.map((reference, index) => (
          <li key={`${reference.url}-${index}`} style={{ "--c": KIND_COLOR[reference.kind] } as React.CSSProperties}>
            <a href={reference.url} target="_blank" rel="noopener noreferrer">
              <small>
                {reference.kind === "video" && youtubeVideoId(reference.url) && <i aria-hidden="true" className="play" />}
                {KIND_LABEL[reference.kind]}
                <span>{[reference.author, referenceHost(reference.url)].filter(Boolean).join(" · ")}</span>
              </small>
              <b>{reference.title}</b>
              {reference.note && <span>{reference.note}</span>}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
