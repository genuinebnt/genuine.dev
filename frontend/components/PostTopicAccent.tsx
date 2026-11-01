"use client";

import { useEffect } from "react";
import { applyPostTopic, clearPostTopic } from "../lib/theme";

/** Tints a post page with its topic's colour while it's open. */
export function PostTopicAccent({ topic }: { topic: string }) {
  useEffect(() => {
    applyPostTopic(topic);
    return () => clearPostTopic();
  }, [topic]);

  return null;
}
