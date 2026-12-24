"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { filterTerms, glossaryLetters, relatedTerms, usedInLabel, type Appearance, type Appearances, type GlossaryTerm } from "../../lib/glossary";
import { motionIsReduced } from "../../lib/motion";
import { followPage } from "../../lib/pageFrame";
import { plural } from "../../lib/plural";
import { Fold } from "../extras/Fold";
import { PageSearch } from "../extras/PageSearch";
import { useOneOpen } from "../extras/useOneOpen";
import EmptyState from "../ui/EmptyState";
import ScrollStrip from "../ui/ScrollStrip";

const ALPHABET = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
/** Cells in a term's usage strip; a term in more posts than this fills it. */
const TICKS = 8;
/** Posts listed under a term before "Show all". */
const SHOWN = 3;

const groupId = (letter: string) => `gl-${letter === "#" ? "other" : letter}`;

const scrollToId = (id: string, block: ScrollLogicalPosition) =>
  document.getElementById(id)?.scrollIntoView({ block, behavior: motionIsReduced() ? "instant" : "smooth" });

function Uses({ uses, inks }: { uses: Appearance[]; inks: Record<string, string> }) {
  const [all, setAll] = useState(false);
  if (uses.length === 0) return <p className="xt-meta">No post uses it yet.</p>;
  return (
    <>
      <p className="xt-label">
        <span className="dot" />
        Where it appears · {plural(uses.length, "post")}
      </p>
      <ul className="gl-uses">
        {(all ? uses : uses.slice(0, SHOWN)).map((use) => (
          <li key={use.slug}>
            <Link href={`/writing/${use.slug}`}>
              <b style={{ "--t": inks[use.topic] } as CSSProperties}>
                <span>{use.title}</span>
              </b>
              {use.excerpt && (
                <q>
                  {use.excerpt.before}
                  <mark>{use.excerpt.matched}</mark>
                  {use.excerpt.after}
                </q>
              )}
            </Link>
          </li>
        ))}
      </ul>
      {uses.length > SHOWN && (
        <button className="k-btn sm" type="button" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${uses.length}`}
        </button>
      )}
    </>
  );
}

/** The A–Z of terms (docs/redesign board 53): a letter ruler, a search, and one term open with where it is used. */
export function GlossaryShelf({ terms, appearances, topicInks }: { terms: GlossaryTerm[]; appearances: Appearances; topicInks: Record<string, string> }) {
  const [query, setQuery] = useState("");
  const { open, setOpen, toggle } = useOneOpen(glossaryLetters(terms)[0]?.terms[0].id ?? null);
  const shown = useMemo(() => filterTerms(terms, query), [terms, query]);
  const groups = useMemo(() => glossaryLetters(shown), [shown]);
  const suggestions = useMemo(() => terms.map((entry) => ({ value: entry.term })), [terms]);
  const openLetter = groups.find((group) => group.terms.some((entry) => entry.id === open))?.letter;
  const [letterHere, setLetterHere] = useState<string | null>(null);
  const litLetter = letterHere ?? openLetter;
  const letters = groups.some((group) => group.letter === "#") ? [...ALPHABET, "#"] : ALPHABET;

  const ruler = useRef<HTMLElement>(null);

  // On a phone the letters stay in sight, and the lit one is the letter being read. Before the first has gone up under them it is the
  // one with the open term.
  useEffect(
    () =>
      followPage(() => {
        const edge = ruler.current?.getBoundingClientRect().bottom ?? 0;
        return groups.filter(({ letter }) => (document.getElementById(groupId(letter))?.getBoundingClientRect().top ?? Infinity) <= edge + 1).at(-1)?.letter ?? null;
      }, setLetterHere),
    [groups],
  );

  // A hovercard or a shared link lands on `/glossary#<id>`: that term opens and comes to the middle.
  useEffect(() => {
    const openFromHash = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!terms.some((entry) => entry.id === id)) return;
      setQuery("");
      setOpen(id);
      // Once the row has its open height, or the middle is measured against the closed one.
      requestAnimationFrame(() => scrollToId(id, "center"));
    };
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    return () => window.removeEventListener("hashchange", openFromHash);
  }, [terms, setOpen]);

  const jumpTo = (letter: string) => {
    const group = groups.find((entry) => entry.letter === letter);
    if (!group) return;
    setOpen(group.terms[0].id);
    requestAnimationFrame(() => scrollToId(groupId(letter), "start"));
  };

  return (
    <>
      <div className="xt-tools">
        <nav ref={ruler} className="gl-ruler" aria-label="Jump to a letter">
          <ScrollStrip className="gl-ruler-row" selected={litLetter}>
            {letters.map((letter) => (
              <button
                key={letter}
                type="button"
                disabled={!groups.some((group) => group.letter === letter)}
                aria-current={letter === litLetter ? "true" : undefined}
                onClick={() => jumpTo(letter)}
              >
                {letter}
              </button>
            ))}
          </ScrollStrip>
        </nav>
        <PageSearch label="Search terms" value={query} onChange={setQuery} items={suggestions} recentScope="glossary" />
      </div>
      {terms.length === 0 ? (
        <EmptyState title="No terms yet" query="glossary" text="Words a post leans on get one definition here, shown on hover wherever they appear." />
      ) : groups.length === 0 ? (
        <EmptyState title="No terms match" text="Try fewer words." />
      ) : (
        <div className="xt-panel">
          {groups.map(({ letter, terms: group }) => (
            <section key={letter} id={groupId(letter)} className="gl-group" aria-label={letter}>
              <div className="gl-letter" aria-hidden>
                {letter}
              </div>
              <div>
                {group.map((entry) => {
                  const isOpen = open === entry.id;
                  const uses = appearances[entry.id] ?? [];
                  const related = relatedTerms(entry, terms, appearances);
                  return (
                    <article key={entry.id} id={entry.id} className="xt-row gl-entry" data-open={isOpen ? "" : undefined}>
                      <h2>
                        <button type="button" aria-expanded={isOpen} onClick={(event) => toggle(entry.id, event.currentTarget)}>
                          <span className="gl-name">{entry.term}</span>
                          <span className="gl-peek" aria-hidden={isOpen}>
                            {entry.definition}
                          </span>
                          <span className="gl-used" aria-label={usedInLabel(entry.used_in)}>
                            <span className="gl-ticks" aria-hidden>
                              {Array.from({ length: TICKS }, (_, i) => (
                                <s key={i} className={i < entry.used_in ? "on" : undefined} />
                              ))}
                            </span>
                            <b aria-hidden>{entry.used_in}</b>
                          </span>
                        </button>
                      </h2>
                      <Fold open={isOpen}>
                        <div className="xt-body">
                          <p className="gl-def">{entry.definition}</p>
                          <Uses uses={uses} inks={topicInks} />
                          {related.length > 0 && (
                            <p className="gl-see">
                              <span className="xt-meta">See also</span>
                              {related.map((other) => (
                                <a key={other.id} className="k-chip sm" href={`#${other.id}`}>
                                  {other.term}
                                </a>
                              ))}
                            </p>
                          )}
                        </div>
                      </Fold>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
