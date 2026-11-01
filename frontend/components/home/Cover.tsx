import type { Topic } from "../../lib/topic";

/** A topic's animated cover motif (`.cov-*` in _reading-kit.scss), with an optional caption. */
export function Cover({ cover, caption }: { cover: Topic["cover"]; caption?: string | null }) {
  return (
    <span className={`cov cov-${cover}`} aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
      <i />
      <i />
      {caption && <em>{caption}</em>}
    </span>
  );
}
