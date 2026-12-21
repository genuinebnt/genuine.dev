"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Typeahead } from "../ui/Typeahead";

/** The search field on the not-found page: what was meant may not share a word with the address that was typed. */
export function SiteSearchField() {
  const router = useRouter();
  const [text, setText] = useState("");
  return (
    <Typeahead
      className="k-inp st-search"
      placeholder="Search the site"
      aria-label="Search the site"
      value={text}
      onChange={setText}
      onSubmit={(query) => query.trim() && router.push(`/discover?q=${encodeURIComponent(query.trim())}`)}
    />
  );
}
