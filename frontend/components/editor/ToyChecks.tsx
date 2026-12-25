"use client";

import { useEffect, useState } from "react";
import { tryToy, type Tried } from "../../lib/toy/trial";
import LineIcon from "../ui/LineIcon";

/** What was looked at before a toy is offered, and what came of it (docs/redesign/DrawingAndMedia.html section 6). */
export default function ToyChecks({ source }: { source: string }) {
  const [tried, setTried] = useState<{ source: string; result: Tried }>();
  useEffect(() => {
    let live = true;
    void tryToy(source).then((result) => live && setTried({ source, result }));
    return () => {
      live = false;
    };
  }, [source]);

  if (tried?.source !== source)
    return (
      <p className="toy-ck-wait" role="status">
        Trying it on a small phone, with the keyboard and with animation off…
      </p>
    );
  if (tried.result.untried) return <p className="toy-ck-wait">{tried.result.problem}</p>;
  return (
    <ul className="toy-ck" aria-label="What was checked">
      {tried.result.looks.map(({ said, why }) => (
        <li key={said} className={why ? "no" : undefined}>
          <i aria-hidden="true"><LineIcon name={why ? "close" : "check"} size={12} /></i>
          <span>
            {said}
            {why && <small>{why}</small>}
          </span>
        </li>
      ))}
    </ul>
  );
}
