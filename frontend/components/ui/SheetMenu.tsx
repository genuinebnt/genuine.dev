"use client";

import Link from "next/link";

/** One thing to do, or one place to go. */
export type SheetAction = { id: string; name: string; /** A path in a 16 × 16 box. */ icon: string; /** What it is set to, or how much there is of it. */ note?: string } & (
  | { run: () => void }
  | { /** A file to download. */ file: string }
  | { href: string; /** Follows the link once the sheet has left: it stands on an entry of its own in the browser's history. */ go: (href: string) => void }
);

/** A list of actions in a phone's sheet: the ⋯ of an article, and "You" (Refresh board 55). */
export function SheetMenu({ actions, label }: { actions: SheetAction[]; label?: string }) {
  return (
    <div className="k-sheet-menu" role={label ? "group" : undefined} aria-label={label}>
      {actions.map((action) => {
        const face = (
          <>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={action.icon} />
            </svg>
            <span>{action.name}</span>
            {action.note && <small>{action.note}</small>}
          </>
        );
        if ("file" in action)
          return (
            <a key={action.id} href={action.file} download>
              {face}
            </a>
          );
        if ("href" in action)
          return (
            <Link
              key={action.id}
              href={action.href}
              onNavigate={(event) => {
                event.preventDefault();
                action.go(action.href);
              }}
            >
              {face}
            </Link>
          );
        return (
          <button key={action.id} type="button" onClick={action.run}>
            {face}
          </button>
        );
      })}
    </div>
  );
}
