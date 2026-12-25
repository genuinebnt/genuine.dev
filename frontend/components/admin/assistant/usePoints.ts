"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { AdminItem } from "../../../lib/admin/types";
import { adminList, adminListSeries, adminParts } from "../../../lib/admin/client";
import { partKind } from "../../../lib/agent/askedBlocks";
import { pointedPost, pointedSeries, pointersIn, type Pointed, type Pointer, type PostParts } from "../../../lib/agent/pointAt";
import type { SeriesRecord } from "../../../lib/series";

export type Lists = { posts: AdminItem[]; series: SeriesRecord[] };

/** How long the list of posts and series is good for: a post made in another tab is there the next time `@` is typed. */
const LISTS_KEEP_MS = 30_000;

/** One list for every message box and every sent message on the page. */
let kept: { at: number; lists: Promise<Lists> } | null = null;

function readLists(): Promise<Lists> {
  if (kept && Date.now() - kept.at < LISTS_KEEP_MS) return kept.lists;
  const lists = Promise.all([adminList(), adminListSeries()]).then(([posts, series]) => ({ posts, series }));
  const now = { at: Date.now(), lists };
  kept = now;
  // One that failed is not kept, so the next look tries again.
  lists.catch(() => kept === now && (kept = null));
  return lists;
}

const names = ({ posts, series }: Lists, pointer: Pointer) => (pointer.series ? series : posts).some(({ slug }) => slug === pointer.slug);

/** Your posts and series, read once `needed`. `onError` hears of a failure once each time they are needed. */
export function useLists(needed: boolean, onError?: () => void): Lists | null {
  const [lists, setLists] = useState<Lists | null>(null);
  useEffect(() => {
    if (!needed) return;
    let live = true;
    readLists().then(
      (read) => live && setLists(read),
      () => live && onError?.(),
    );
    return () => {
      live = false;
    };
  }, [needed, onError]);
  return lists;
}

/** The `@…` in `text` that name something there is, each where it stands. */
export function useKnownPointers(text: string): Pointer[] {
  const pointers = useMemo(() => pointersIn(text), [text]);
  const lists = useLists(pointers.length > 0);
  return useMemo(() => (lists ? pointers.filter((pointer) => names(lists, pointer)) : []), [lists, pointers]);
}

/** What a thing that is pointed at is called: a part by its own words once its post was read, until then by its address. */
function titleIn(ref: string, lists: Lists | null, posts: Record<string, PostParts>): string {
  const [slug, id] = ref.split("#");
  if (id === undefined) return lists?.posts.find((post) => post.slug === slug)?.title ?? ref;
  const part = posts[slug]?.parts.find((one) => one.id === id);
  return part ? part.title || partKind(part.kind) : id.replace(/-/g, " ");
}

/** The same for a message that was sent, whose posts are not read again to show it. */
export function useTitles(needed: boolean): (ref: string) => string {
  const lists = useLists(needed);
  return useCallback((ref: string) => titleIn(ref, lists, {}), [lists]);
}

/** A thing the message points at, as its card under the box says it. */
export type Shown = { pointer: Pointer; title: string; about: string; /** The post has no such part any more. */ missing: boolean; chars: number };

/** Something a message points at is not in its post any more. */
export class PartGone extends Error {
  constructor(
    readonly pointer: Pointer,
    readonly post: PostParts,
  ) {
    super(`${pointer.ref} is gone`);
  }
}

/**
 * What the words in the message box point at: the lists the `@` menu offers, the parts of a post once they are asked for, and what all of it is called.
 * `also` are the posts whose parts are needed besides those the words name, for a menu or for the fields of a block.
 */
export function usePoints(text: string, { listing, also, onError }: { listing: boolean; also: readonly string[]; onError: () => void }) {
  const pointers = useMemo(() => pointersIn(text), [text]);
  const lists = useLists(listing || pointers.length > 0 || also.length > 0, onError);
  const [posts, setPosts] = useState<Record<string, PostParts>>({});
  const known = useMemo(() => (lists ? pointers.filter((pointer) => names(lists, pointer)) : []), [lists, pointers]);

  const readPost = useCallback(async (slug: string) => {
    const read = await adminParts(slug);
    setPosts((all) => ({ ...all, [slug]: read }));
    return read;
  }, []);

  const wanted = [...new Set([...known.filter(({ series }) => !series).map(({ slug }) => slug), ...also.filter((slug) => lists?.posts.some((post) => post.slug === slug))])].join(" ");
  useEffect(() => {
    // Sending reads them again and says so when it cannot; until then a card without its title is the only loss.
    for (const slug of wanted.split(" ").filter(Boolean)) void readPost(slug).catch(() => undefined);
  }, [wanted, readPost]);

  const shown = useMemo((): Shown[] => {
    if (!lists) return [];
    const seen = new Set<string>();
    return known.flatMap((pointer): Shown[] => {
      if (seen.has(pointer.ref)) return [];
      seen.add(pointer.ref);
      if (pointer.series) {
        const series = lists.series.find(({ slug }) => slug === pointer.slug);
        return series ? [{ pointer, title: series.name, about: "Series", missing: false, chars: pointedSeries(pointer, series, lists.posts).text.length }] : [];
      }
      const listed = lists.posts.find(({ slug }) => slug === pointer.slug);
      const post = posts[pointer.slug];
      if (!listed) return [];
      if (pointer.part === null) return [{ pointer, title: listed.title, about: listed.status, missing: false, chars: post?.text.length ?? 0 }];
      const part = post?.parts.find(({ id }) => id === pointer.part);
      // What stands above the first heading has no words of its own to be called by.
      if (part) return [{ pointer, title: part.title || partKind(part.kind), about: `${part.title ? `${partKind(part.kind)} ` : ""}in ${listed.title}`, missing: false, chars: part.text.length }];
      return [{ pointer, title: `#${pointer.part}`, about: post ? `Not in ${listed.title} any more` : `in ${listed.title}`, missing: post !== undefined, chars: 0 }];
    });
  }, [lists, known, posts]);

  const titleOf = useCallback((ref: string) => titleIn(ref, lists, posts), [lists, posts]);

  /** What `said` points at, read as it is now; of `places` only where they are. Throws `PartGone` for a part that is not there. */
  const read = useCallback(
    async (said: string, places: ReadonlySet<string>): Promise<Pointed[]> => {
      const named = pointersIn(said);
      if (named.length === 0) return [];
      const all = await readLists();
      const found = named.filter((pointer, at) => names(all, pointer) && named.findIndex(({ ref }) => ref === pointer.ref) === at);
      const taken = new Map(await Promise.all([...new Set(found.filter(({ series }) => !series).map(({ slug }) => slug))].map(async (slug) => [slug, await readPost(slug)] as const)));
      return found.map((pointer) => {
        const series = pointer.series && all.series.find(({ slug }) => slug === pointer.slug);
        if (series) return pointedSeries(pointer, series, all.posts);
        const post = taken.get(pointer.slug);
        if (!post) throw new Error(`${pointer.ref} was not read`);
        const pointed = pointedPost(pointer, post, places.has(pointer.ref));
        if (!pointed) throw new PartGone(pointer, post);
        return pointed;
      });
    },
    [readPost],
  );

  return useMemo(() => ({ lists, posts, known, shown, titleOf, read }), [lists, posts, known, shown, titleOf, read]);
}
