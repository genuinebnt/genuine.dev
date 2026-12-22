import type { Metadata } from "next";
import { ExtrasNumeralView } from "../../components/extras/ExtrasNumeralView";
import { ExtrasPage } from "../../components/extras/ExtrasPage";
import { NewsletterForm } from "../../components/footer/NewsletterForm";
import { IssueList } from "../../components/newsletter/IssueList";
import { getPosts } from "../../lib/api";
import { fetchNewsletterIssues } from "../../lib/newsletter";
import { fetchSiteFeatures } from "../../lib/siteTheme";

export const metadata: Metadata = { title: "Newsletter archive" };
export const dynamic = "force-dynamic";

/** "Every issue, on the web": lets a new reader see what they would get before subscribing. */
export default async function Newsletter() {
  const [issues, posts, features] = await Promise.all([fetchNewsletterIssues(), getPosts(), fetchSiteFeatures()]);
  const summaries = Object.fromEntries(posts.map((post) => [post.slug, post.summary ?? ""]));
  return (
    <ExtrasPage
      page="newsletter"
      eyebrow="Newsletter"
      title="Every issue, on the web"
      lede="One email when a new post is out. Read the old ones first."
      colour="var(--grn)"
      aside={
        features.newsletter ? (
          <div className="nl-subscribe">
            <NewsletterForm id="nl-archive" />
          </div>
        ) : (
          <ExtrasNumeralView value={issues.length} unit={issues.length === 1 ? "issue" : "issues"} />
        )
      }
    >
      <IssueList issues={issues} summaries={summaries} />
    </ExtrasPage>
  );
}
