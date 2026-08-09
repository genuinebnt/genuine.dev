import type { ReactNode } from "react";

/**
 * Shared page header (eyebrow + title, optional right-aligned action).
 * Keeps admin/editor/auth pages visually consistent with the public site.
 *
 * The eyebrow is deliberately unaccented: a section's colour is carried by
 * `--section-acc` on its shell (and by the active nav link), so tinting the
 * eyebrow too made the same statement three times at the top of every page.
 */
export function PageHeader({
  eyebrow,
  title,
  action,
}: {
  eyebrow?: string;
  title: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="page-header reveal">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1 className="ph-title">{title}</h1>
      </div>
      {action && <div className="page-header-action">{action}</div>}
    </div>
  );
}
