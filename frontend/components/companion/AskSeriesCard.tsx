"use client";

import AskCard from "./AskCard";

const STARTERS = ["What will I be able to do after it?", "Which part should I start with?"];

/** "Ask this series" on a series page (board 28, M287): the helper reads the published parts, and its answers link to them. */
export default function AskSeriesCard({ series }: { series: string }) {
  return (
    <AskCard
      about="Ask this series"
      tile="ask-series"
      kicker="✦ Ask this series"
      placeholder="Ask a question about this series…"
      starters={STARTERS}
      request={(question) => ({ series, task: "ask", question })}
    />
  );
}
