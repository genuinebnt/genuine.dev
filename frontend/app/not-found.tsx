"use client";

import { pageTitle } from "@/lib/pageTitle";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { SiteSearchField } from "../components/status/SiteSearchField";
import { StatusFrame } from "../components/status/StatusFrame";
import { Suggestions } from "../components/status/Suggestions";

export default function NotFound() {
  const path = usePathname();

  useEffect(() => {
    document.title = pageTitle("404");
  }, []);

  return (
    <StatusFrame
      fault="missing"
      tone="var(--vio)"
      eyebrow="Page not found"
      title={`Nothing lives at ${path}`}
      lede="It may have moved, or the link has a typo. Search, or try a close match."
      code="404"
      codeCaption="not found"
      actions={<Link href="/" className="k-btn go">Home</Link>}
    >
      <SiteSearchField />
      <Suggestions path={path} />
    </StatusFrame>
  );
}
