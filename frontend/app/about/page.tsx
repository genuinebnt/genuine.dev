import { notFound } from "next/navigation";
import { getDoc } from "../../lib/api";
import { fetchSiteProfile } from "../../lib/siteProfile";
import AboutDocPage from "../../components/AboutDocPage";

export const dynamic = "force-dynamic";

export default async function About() {
  const [doc, profile] = await Promise.all([getDoc("pages", "about"), fetchSiteProfile()]);
  if (!doc) notFound();
  return <AboutDocPage doc={doc} profile={profile} />;
}
