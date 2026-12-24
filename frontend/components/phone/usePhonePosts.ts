"use client";

import { useEffect, useMemo, useState } from "react";
import type { PostItem } from "../../lib/api";
import { newestNewPosts } from "../../lib/home";
import { useReadHistory } from "../../lib/readHistory";
import { useSavedPosts } from "../../lib/savedPosts";
import { deriveTopic, topicColor, type Topic } from "../../lib/topic";
import type { PhonePost } from "./PostParts";

/** What this reader has done with `posts`, and one of them told the way a phone's lists draw it. */
export function usePhonePosts(posts: PostItem[], topics: Topic[]) {
  const history = useReadHistory();
  const saved = useSavedPosts();
  // "New" is the visitor's own clock, so it waits for the page to mount.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);
  const markedNew = useMemo(() => (now === null ? null : newestNewPosts(posts, now)), [posts, now]);

  const names = new Map(topics.map((topic) => [topic.key, topic.label]));
  const nameOf = (key: string) => names.get(key) ?? key;
  const describe = (post: PostItem): PhonePost => {
    const key = deriveTopic(post.metadata);
    return {
      post,
      topic: key ? { label: nameOf(key), color: topicColor(key) } : null,
      percent: history[post.slug]?.percent ?? 0,
      isNew: markedNew?.has(post.slug) ?? false,
      saved: saved.has(post.slug),
    };
  };
  return { history, saved, nameOf, describe };
}
