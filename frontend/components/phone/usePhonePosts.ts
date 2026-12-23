"use client";

import { useEffect, useState } from "react";
import type { PostItem } from "../../lib/api";
import { isNewPost } from "../../lib/home";
import { useReadHistory } from "../../lib/readHistory";
import { useSavedPosts } from "../../lib/savedPosts";
import { deriveTopic, topicColor, type Topic } from "../../lib/topic";
import type { PhonePost } from "./PostParts";

/** What this reader has done with the posts, and a post told the way a phone's lists draw it. */
export function usePhonePosts(topics: Topic[]) {
  const history = useReadHistory();
  const saved = useSavedPosts();
  // "New" is the visitor's own clock, so it waits for the page to mount.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);

  const names = new Map(topics.map((topic) => [topic.key, topic.label]));
  const nameOf = (key: string) => names.get(key) ?? key;
  const describe = (post: PostItem): PhonePost => {
    const key = deriveTopic(post.metadata);
    return {
      post,
      topic: key ? { label: nameOf(key), color: topicColor(key) } : null,
      percent: history[post.slug]?.percent ?? 0,
      isNew: now !== null && isNewPost(post.date, now),
      saved: saved.has(post.slug),
    };
  };
  return { history, saved, nameOf, describe };
}
