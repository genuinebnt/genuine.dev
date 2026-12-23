/** The site's mark: four tiles in its colours, the last one empty. */
export function LogoMark() {
  return (
    <span className="k-mk" aria-hidden="true">
      <span style={{ background: "var(--acc)" }} />
      <span style={{ background: "var(--vio)" }} />
      <span style={{ background: "var(--grn)" }} />
      <span style={{ boxShadow: "inset 0 0 0 1px var(--line)" }} />
    </span>
  );
}
