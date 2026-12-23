"use client";

import { useInsertionEffect } from "react";
import { applyPostTopic, clearPostTopic } from "../lib/theme";

/**
 * Tints a post page with its topic's colour while it's open. It is a style, so it is set with the page's own
 * markup: every element inherits the accent, and setting it a moment later makes the browser restyle the whole post again.
 */
export function PostTopicAccent({ topic }: { topic: string }) {
  useInsertionEffect(() => {
    applyPostTopic(topic);
    return () => clearPostTopic();
  }, [topic]);

  return null;
}
