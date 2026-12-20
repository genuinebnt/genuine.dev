/** The check a copy button turns into (M71): it draws itself, and sits still under Reduce motion. Same shape as `CHECK_SVG` in lib/copyCheck.ts. */
export default function CheckMark() {
  return (
    <svg className="k-chk" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.5 8.5l3 3 6-6.5" />
    </svg>
  );
}
