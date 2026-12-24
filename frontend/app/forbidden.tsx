import Link from "next/link";
import { StatusFrame } from "../components/status/StatusFrame";

/** Rendered by `forbidden()`: the page exists but isn't public yet (a draft). */
export default function Forbidden() {
  return (
    <StatusFrame
      fault="closed"
      tone="var(--bad)"
      eyebrow="Forbidden"
      title="You can't open this one."
      lede="It's a draft or a private page. If someone sent you the link, ask them for a preview link instead."
      code="403"
      codeCaption="forbidden"
      actions={
        <>
          <Link href="/" className="k-btn">Home</Link>
          <Link href="/writing" className="k-btn ghost">All articles</Link>
        </>
      }
    />
  );
}
