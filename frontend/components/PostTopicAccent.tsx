"use client";

import { useServerInsertedHTML } from "next/navigation";
import { useInsertionEffect, useRef } from "react";
import { applyPostTopic, clearPostTopic, postTopicBootScript } from "../lib/theme";

/**
 * Tints a post page with its topic's colour while it's open. It is a style, so it is set with the page's own
 * markup: every element inherits the accent, and setting it a moment later makes the browser restyle the whole post again.
 */
export function PostTopicAccent({ topic, nonce }: { topic: string; nonce?: string }) {
  const inserted = useRef(false);
  useServerInsertedHTML(() => {
    if (inserted.current || !topic) return null;
    inserted.current = true;
    return <script nonce={nonce} dangerouslySetInnerHTML={{ __html: postTopicBootScript(topic) }} />;
  });

  useInsertionEffect(() => {
    applyPostTopic(topic);
    return () => clearPostTopic();
  }, [topic]);

  return null;
}
