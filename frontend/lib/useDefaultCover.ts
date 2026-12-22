"use client";

import { useEffect, useMemo, useState } from "react";
import { getPosts, type PostItem } from "./api";
import { withDefaultCovers } from "./cover/defaults";
import { parseCoverSpec, type CoverSpec } from "./cover/spec";
import { fetchTopics, type Topic } from "./topic";

let cachedSite: Promise<[PostItem[], Topic[]]> | null = null;

/** The fields of the post being looked at; its cover, if any, is left out so the pick is the automatic one. */
export type CoverSubject = { slug: string; title: string; summary: string | null; metadata: Record<string, unknown> };

/**
 * The drawing the site gives `subject` when its author chooses none: the same rule as the public
 * lists, over the published posts. Undefined until they arrive.
 */
export function useDefaultCover(subject: CoverSubject): CoverSpec | undefined {
  const [site, setSite] = useState<[PostItem[], Topic[]]>();
  useEffect(() => {
    let live = true;
    void (cachedSite ??= Promise.all([getPosts(), fetchTopics()])).then((value) => live && setSite(value));
    return () => {
      live = false;
    };
  }, []);
  return useMemo(() => {
    if (!site) return undefined;
    const [published, topics] = site;
    const stored = published.find((post) => post.slug === subject.slug);
    const metadata: Record<string, unknown> = { ...stored?.metadata, ...subject.metadata };
    delete metadata.cover;
    const post: PostItem = { reading_min: 0, date: null, updated: "", ...stored, ...subject, metadata };
    const others = published.filter((entry) => entry.slug !== subject.slug);
    const drawn = withDefaultCovers([...others, post], topics).at(-1);
    return parseCoverSpec(drawn?.metadata?.cover);
  }, [site, subject]);
}
