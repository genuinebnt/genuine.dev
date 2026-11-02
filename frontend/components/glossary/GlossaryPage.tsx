import type { CSSProperties } from "react";
import { glossaryLetters, usedInLabel, type GlossaryTerm } from "../../lib/glossary";

/** "Terms, defined once" (Extras board): the A–Z page behind every glossary hovercard. */
export function GlossaryPage({ terms }: { terms: GlossaryTerm[] }) {
  const letters = glossaryLetters(terms);
  return (
    <div className="ly-page">
      <section className="fd gl">
        <div className="k-eyebrow" style={{ "--c": "var(--vio)" } as CSSProperties}>
          <span className="dot" />
          Glossary
        </div>
        <h1>Terms, defined once</h1>
        {letters.length === 0 ? (
          <div className="k-empty">
            <h4>No terms yet</h4>
            <p>Words a post leans on get one definition here, shown on hover wherever they appear.</p>
          </div>
        ) : (
          <>
            <nav className="gl-jump" aria-label="Jump to a letter">
              {letters.map(({ letter }) => (
                <a key={letter} className="k-chip sm" href={`#gl-${letter === "#" ? "other" : letter}`}>
                  {letter}
                </a>
              ))}
            </nav>
            {letters.map(({ letter, terms: group }) => (
              <div key={letter} id={`gl-${letter === "#" ? "other" : letter}`} className="gl-group">
                <div className="k-sech">
                  <span className="t">{letter}</span>
                  <span className="rule" />
                </div>
                <div className="ly-cards">
                  {group.map((entry) => (
                    <div key={entry.id} id={entry.id} className="ly-it gl-term-card">
                      <div className="ly-itt">
                        <h5>{entry.term}</h5>
                        <span>{usedInLabel(entry.used_in)}</span>
                      </div>
                      <p>{entry.definition}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </>
        )}
      </section>
    </div>
  );
}
