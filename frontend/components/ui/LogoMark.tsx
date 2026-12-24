/** The site's mark: four tiles in its colours, or in those of the theme it wears (`Icon.colours`), the last one empty. */
export function LogoMark() {
  return (
    <span className="k-mk" aria-hidden="true">
      <span style={{ background: "var(--mark-a, var(--acc))" }} />
      <span style={{ background: "var(--mark-b, var(--vio))" }} />
      <span style={{ background: "var(--mark-c, var(--grn))" }} />
      <span style={{ boxShadow: "inset 0 0 0 1px var(--line)" }} />
    </span>
  );
}
