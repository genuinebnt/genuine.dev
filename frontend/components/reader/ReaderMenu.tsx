"use client";

/** One thing to do with the article. */
export type ReaderAction = { id: string; name: string; /** A path in a 16 × 16 box. */ icon: string; /** What it is set to, or how much there is of it. */ note?: string } & (
  | { run: () => void }
  | { /** A file to download. */ file: string }
);

/** What the ⋯ of a phone's reading bar opens: everything the article can do besides being read, as one list (Refresh board 55). */
export function ReaderMenu({ actions }: { actions: ReaderAction[] }) {
  return (
    <div className="rdr-menu">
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
        return "file" in action ? (
          <a key={action.id} href={action.file} download>
            {face}
          </a>
        ) : (
          <button key={action.id} type="button" onClick={action.run}>
            {face}
          </button>
        );
      })}
    </div>
  );
}
