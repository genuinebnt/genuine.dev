"use client";

import { useEffect, useId, useState } from "react";
import { basedOnLine, keyOf, knownSources, loadSources, sourceWords, together, type Asker, type Source } from "../../../lib/agent/basedOn";
import Chevron from "./Chevron";
import { Icon } from "./icons";

/**
 * The line on a suggestion that says which words behind it the owner did not write, opened to name each one
 * (docs/redesign/AssistantScreens.html). A suggestion made from the owner's own words has no line. When it cannot be found
 * out, the card says that: silence would read as "only your words".
 */
export default function BasedOn({ askers }: { askers: Asker[] }) {
  const [read, setRead] = useState<Source[] | "unknown">();
  const [open, setOpen] = useState(false);
  const [tries, setTries] = useState(0);
  const list = useId();
  // The askers are new objects at every draw; what they ask about is these words.
  const about = JSON.stringify([...new Map(askers.map(({ run, asked_at, steps }) => [keyOf({ run, asked_at, steps }), { run, asked_at, steps }])).values()]);
  useEffect(() => {
    let current = true;
    Promise.all((JSON.parse(about) as Asker[]).map(loadSources)).then(
      (all) => current && setRead(together(all)),
      () => current && setRead("unknown"),
    );
    return () => {
      current = false;
    };
  }, [about, tries]);
  // Known already when the card is drawn, or what was known before the run did more.
  const sources = knownSources(askers) ?? read;
  if (sources === "unknown") {
    return (
      <div className="ag-src">
        <button type="button" onClick={() => setTries(tries + 1)}>
          <Icon name="globe" size={16} />
          <span>Couldn’t check whether this is based on words you didn’t write. Try again</span>
        </button>
      </div>
    );
  }
  if (!sources || sources.length === 0) return null;
  return (
    <div className="ag-src">
      <button type="button" aria-expanded={open} aria-controls={list} onClick={() => setOpen(!open)}>
        <Icon name="globe" size={16} />
        <span>{basedOnLine(sources)}</span>
        <Chevron />
      </button>
      <ul id={list} hidden={!open}>
        {sources.map((source, index) => {
          const { title, detail, href } = sourceWords(source);
          return (
            <li key={index}>
              {href ? (
                <a href={href} target="_blank" rel="noopener noreferrer">
                  {title}
                </a>
              ) : (
                <b>{title}</b>
              )}
              {detail && <span>{detail}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
