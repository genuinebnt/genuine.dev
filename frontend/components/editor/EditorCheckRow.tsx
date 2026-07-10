import type { EditorDiag } from "../../lib/editorDiagnostics";

type Variant = "sidebar" | "modal";

export default function EditorCheckRow({
  diag,
  variant,
  onJump,
}: {
  diag: EditorDiag;
  variant: Variant;
  onJump?: (diag: EditorDiag) => void;
}) {
  if (variant === "modal") {
    return (
      <div className="check-row">
        <span className={`cr-ic ${diag.type === "warn" ? "warn" : "ok"}`}>
          {diag.type === "warn" ? "▲" : "✓"}
        </span>
        <div className="cr-body">
          <div className="cr-label">{diag.msg}</div>
          <div className="cr-sub">{diag.sub}</div>
          {diag.type === "warn" && diag.fixLabel && onJump && (
            <button type="button" className="cr-action" onClick={() => onJump(diag)}>
              go to editor
            </button>
          )}
        </div>
      </div>
    );
  }

  const icon = diag.type === "warn" ? "▲" : diag.type === "ok" ? "✓" : "i";

  // Anything that names a location is worth clicking, not just the few diagnostics that
  // carry a `fixLabel` — previously the rest were inert despite showing an "L42" badge.
  const jumpable = Boolean(onJump) && (diag.lineNum != null || Boolean(diag.headingText));

  return (
    <div
      className={`diag-item ${diag.type === "warn" ? "warn-d" : diag.type}${jumpable ? " diag-jumpable" : ""}`}
      role={jumpable ? "button" : undefined}
      tabIndex={jumpable ? 0 : undefined}
      onClick={jumpable ? () => onJump?.(diag) : undefined}
      onKeyDown={
        jumpable
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onJump?.(diag);
              }
            }
          : undefined
      }
    >
      <span className="di-ic">{icon}</span>
      <div className="di-body">
        <div className="di-msg">{diag.msg}</div>
        <div className="di-sub">{diag.sub}</div>
        {diag.fixLabel && onJump && (
          <button
            type="button"
            className="di-fix"
            onClick={(e) => {
              e.stopPropagation();
              onJump(diag);
            }}
          >
            {diag.fixLabel}
          </button>
        )}
      </div>
      {diag.lineNum != null && <span className="di-loc">L{diag.lineNum}</span>}
    </div>
  );
}
