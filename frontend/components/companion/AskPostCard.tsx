"use client";

import type { Heading } from "../../lib/api";
import AskCard from "./AskCard";

/** Two questions worth asking of any post, offered as chips so a reader who does not know what to type can start. */
const STARTERS = ["What is the main idea?", "What should I read next?"];

/** "Ask this post" at the end of a post (board 28, M287). */
export default function AskPostCard({ slug, headings }: { slug: string; headings: Heading[] }) {
  return (
    <AskCard
      about="Ask this post"
      tile="ask-post"
      kicker="✦ Ask this post"
      placeholder="Ask a question about this post…"
      starters={STARTERS}
      headings={headings}
      request={(question) => ({ slug, task: "ask", question })}
    />
  );
}
