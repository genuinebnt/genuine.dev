import type { CSSProperties, ReactNode } from "react";

const ICONS = {
  topic: { tone: "var(--fnc)", path: <path d="M8 1.8 14 5 8 8.2 2 5zM2.4 8 8 11l5.6-3M2.4 11 8 14l5.6-3" /> },
  series: { tone: "var(--acc)", path: <path d="M2.5 3.5h3v9h-3zM6.5 3.5h3v9h-3zM10.8 4l2.6-.6 1.4 8.9-2.7.6z" /> },
  tags: { tone: "var(--grn)", path: <path d="M2 2.5h5.5l6.3 6.3-5 5L2.5 7.5zM5.2 5.5h.1" /> },
  book: { tone: "var(--acc)", path: <path d="M3 2.5h8.5a1.5 1.5 0 0 1 1.5 1.5v9.5H4.5A1.5 1.5 0 0 1 3 12zM3 11.5h10" /> },
  summary: { tone: "var(--vio)", path: <path d="M2.5 4h11M2.5 8h11M2.5 12h6.5" /> },
  address: { tone: "var(--fnc)", path: <path d="M6.8 9.2a2.6 2.6 0 0 0 3.8.2l2.2-2.2a2.7 2.7 0 0 0-3.8-3.8l-.9.9M9.2 6.8a2.6 2.6 0 0 0-3.8-.2L3.2 8.8A2.7 2.7 0 0 0 7 12.6l.9-.9" /> },
  readers: { tone: "var(--fnc)", path: <path d="M8 4c-1.6-1.2-3.6-1.5-6-1.2v9.4c2.4-.3 4.4 0 6 1.2 1.6-1.2 3.6-1.5 6-1.2V2.8C11.6 2.5 9.6 2.8 8 4zM8 4v9.4" /> },
  publish: { tone: "var(--grn)", path: <path d="M14 2 7.2 8.8M14 2 9.7 14 7.2 8.8 2 6.3z" /> },
  seo: { tone: "var(--acc)", path: <path d="M7 2.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9M10.3 10.3 14 14" /> },
  references: { tone: "var(--warn)", path: <path d="M3 9.5V7.5C3 5 4.3 3.5 6.5 3M9.5 9.5V7.5C9.5 5 10.8 3.5 13 3M3 8.5h3v4H3zM9.5 8.5h3v4h-3z" /> },
  ctf: { tone: "var(--bad)", path: <path d="M3.5 14V2.5M3.5 3h9l-2 3 2 3h-9" /> },
  alike: { tone: "var(--vio)", path: <path d="M4 4.5a1.8 1.8 0 1 1 0 .01M12 3.5a1.5 1.5 0 1 1 0 .01M10 12.5a1.8 1.8 0 1 1 0 .01M5.7 4.7l4.8-1M5 6.2l4.2 5M11.7 5l-.9 5.7" /> },
  style: { tone: "var(--vio)", path: <path d="m3 13 .8-3L10.5 3.3l2.2 2.2L6 12.2zM9 4.8 11.2 7" /> },
  code: { tone: "var(--fnc)", path: <path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5" /> },
  reshape: { tone: "var(--acc)", path: <path d="M2.5 2.5h5v5h-5zM9.5 9.5h4v4h-4zM10 3h3.5v3.5M13.5 3 9.5 7M6 13H2.5V9.5" /> },
  outline: { tone: "var(--fnc)", path: <path d="M2.5 4h11M5 8h8.5M5 12h8.5" /> },
  history: { tone: "var(--acc)", path: <path d="M2.8 8a5.2 5.2 0 1 0 1.6-3.8M2.5 2.5v2.7h2.7M8 5v3.2l2.2 1.3" /> },
} satisfies Record<string, { tone: string; path: ReactNode }>;

export type SheetIconName = keyof typeof ICONS;

/** The coloured tile at the head of a row of the inspector. `tone` replaces its own colour, for a row whose value has one. */
export function SheetIcon({ name, tone }: { name: SheetIconName; tone?: string }) {
  const icon = ICONS[name];
  return (
    <i className="ed-ic" style={{ "--i": tone ?? icon.tone } as CSSProperties} aria-hidden="true">
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        {icon.path}
      </svg>
    </i>
  );
}
