"use client";

import { pageTitle } from "@/lib/pageTitle";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { OpenSearchButton } from "../components/status/OpenSearchButton";
import { StatusFrame } from "../components/status/StatusFrame";
import { Suggestions } from "../components/status/Suggestions";

export default function NotFound() {
  const path = usePathname();

  useEffect(() => {
    document.title = pageTitle("404");
  }, []);

  return (
    <StatusFrame
      tone="var(--vio)"
      eyebrow="Page not found"
      title={`Nothing lives at ${path}`}
      lede="It may have moved, or the link has a typo. These are close:"
      code="404"
      codeCaption="not found"
      actions={
        <>
          <Link href="/" className="k-btn go">Home</Link>
          <OpenSearchButton />
        </>
      }
    >
      <Suggestions path={path} />
    </StatusFrame>
  );
}
