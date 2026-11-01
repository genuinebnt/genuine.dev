/** Shown while a page's data loads (docs/redesign States board, "Loading"): placeholders in the shape of a heading and two cards. */
export default function Loading() {
  return (
    <div className="st-loading" role="status" aria-label="Loading">
      <span className="k-sk" style={{ width: "30%", height: 10 }} />
      <span className="k-sk" style={{ width: "80%", height: 34, borderRadius: 10 }} />
      <span className="k-sk" style={{ width: "60%", height: 14 }} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <span className="k-sk" style={{ height: 160, borderRadius: 16 }} />
        <span className="k-sk" style={{ height: 160, borderRadius: 16, animationDelay: "120ms" }} />
      </div>
    </div>
  );
}
