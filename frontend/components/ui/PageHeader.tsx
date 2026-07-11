import type { CSSProperties, ReactNode } from "react";

/**
 * Shared page header (eyebrow + title, optional right-aligned action).
 * Keeps admin/editor/auth pages visually consistent with the public site.
 *
 * `accent` lets a section (Articles/Series/Projects) tint its own eyebrow with one of
 * the theme's semantic CSS vars (e.g. `var(--blue)`), so sections read as distinct from
 * each other while every color still derives from the active theme.
 */
export function PageHeader({
  eyebrow,
  title,
  action,
  accent,
}: {
  eyebrow?: string;
  title: ReactNode;
  action?: ReactNode;
  accent?: string;
}) {
  return (
    <div className="page-header reveal">
      <div>
        {eyebrow && (
          <div className="eyebrow" style={accent ? ({ color: accent } as CSSProperties) : undefined}>
            {eyebrow}
          </div>
        )}
        <h1 className="ph-title">{title}</h1>
      </div>
      {action && <div className="page-header-action">{action}</div>}
    </div>
  );
}
