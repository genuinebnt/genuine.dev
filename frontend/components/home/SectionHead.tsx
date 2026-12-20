import Link from "next/link";

/** A Home section's heading: the mono label, a rule, and the link to the full list (Refresh boards 1 and 2). */
export function SectionHead({ title, href, link }: { title: string; href: string; link: string }) {
  return (
    <div className="hm-sech">
      <h2 className="t">{title}</h2>
      <span className="rule" />
      <Link href={href}>{link}</Link>
    </div>
  );
}
