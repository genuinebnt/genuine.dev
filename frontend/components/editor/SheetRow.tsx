import type { ReactNode } from "react";

/** One quiet line of the inspector's sheet: what it is, a word about it, how many, and the button that acts on it. */
export function SheetRow({ name, about, count, children }: { name: string; about: string; count?: number; children: ReactNode }) {
  return (
    <div className="ed-line">
      <span>
        <b>{name}</b>
        <small>{about}</small>
      </span>
      {count !== undefined && <em>{count}</em>}
      {children}
    </div>
  );
}
