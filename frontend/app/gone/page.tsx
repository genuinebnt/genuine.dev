import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { StatusFrame } from "../../components/status/StatusFrame";
import { RETIRED_PATH_HEADER, findRetired, retiredOnLabel } from "../../lib/retired";

export const metadata: Metadata = { title: "Gone", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Served by the proxy, with status 410, in place of a retired page. */
export default async function Gone() {
  const path = (await headers()).get(RETIRED_PATH_HEADER);
  const page = path ? await findRetired(path) : null;
  if (!page) notFound();
  return (
    <StatusFrame
      fault="missing"
      tone="var(--dim)"
      eyebrow="Gone"
      title={`${page.title} was retired on ${retiredOnLabel(page.retired_on)}.`}
      lede={page.note ?? "This page was taken down on purpose."}
      code="410"
      codeCaption="gone"
      actions={
        <>
          {page.see && (
            <Link href={page.see.href} className="k-btn go">
              {page.see.label}
            </Link>
          )}
          <Link href="/" className={page.see ? "k-btn" : "k-btn go"}>
            Home
          </Link>
        </>
      }
    />
  );
}
