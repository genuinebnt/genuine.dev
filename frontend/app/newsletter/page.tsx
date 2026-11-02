import type { Metadata } from "next";
import { NewsletterArchive } from "../../components/newsletter/NewsletterArchive";
import { fetchNewsletterIssues } from "../../lib/newsletter";

export const metadata: Metadata = { title: "Newsletter archive" };
export const dynamic = "force-dynamic";

export default async function Newsletter() {
  return <NewsletterArchive issues={await fetchNewsletterIssues()} />;
}
