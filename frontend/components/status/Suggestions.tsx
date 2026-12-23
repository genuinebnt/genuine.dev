"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { API } from "../../lib/api";

type Suggestion = { title: string; href: string; match_percent: number };

/** "Did you mean": published pages whose title or address resembles the one that was typed. Renders nothing when there are none. */
export function Suggestions({ path }: { path: string }) {
  const [found, setFound] = useState<Suggestion[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API}/api/suggest?path=${encodeURIComponent(path)}`)
      .then((res) => (res.ok ? (res.json() as Promise<Suggestion[]>) : []))
      .then((items) => !cancelled && setFound(items))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [path]);

  if (found.length === 0) return null;
  return (
    <div className="st-links">
      <span className="st-cap">Close matches for {path}</span>
      {found.map((item) => (
        <Link key={item.href} href={item.href} className="ly-it" style={{ "--c": "var(--acc)" } as React.CSSProperties}>
          <div className="ly-itt">
            <h5>{item.title}</h5>
            <span>{item.match_percent}% match</span>
          </div>
        </Link>
      ))}
    </div>
  );
}
