import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { DigestCadence, NewsletterIssue } from "../../lib/newsletter";
import type { SeriesRecord } from "../../lib/series";
import { ByEmail } from "./ByEmail";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const series = (name: string, parts: number) => ({ slug: name.toLowerCase(), name, parts: Array.from({ length: parts }, () => ({})) }) as unknown as SeriesRecord;
const issue = (number: number): NewsletterIssue => ({ number, slug: `post-${number}`, title: `Post ${number}`, reading_min: 5, sent_on: "2026-12-01" });
const draw = (offer: { series?: SeriesRecord[]; digest?: DigestCadence | null; issues?: NewsletterIssue[] }) =>
  renderToStaticMarkup(<ByEmail id="email" series={offer.series ?? []} digest={offer.digest ?? null} issues={offer.issues ?? []} summaries={{}} />);

describe("following by email", () => {
  it("asks no question while every post is the only thing to send", () => {
    expect(draw({ series: [series("Empty", 0)] })).not.toContain('role="radio"');
  });

  it("offers the digest at the owner's pace, and one series once a series has a part", () => {
    const html = draw({ digest: "monthly", series: [series("Queues", 2)] });
    expect(html).toContain("Monthly digest");
    expect(html).toContain("One series");
  });

  it("keeps the emails older than the three beside the form behind a button that counts them all", () => {
    expect(draw({ issues: [4, 3, 2, 1].map(issue) })).toContain("All 4 past emails");
    expect(draw({ issues: [3, 2, 1].map(issue) })).not.toContain("past emails");
  });

  it("says when the first email goes out while none has", () => {
    expect(draw({})).toContain("Nothing sent yet");
  });
});
