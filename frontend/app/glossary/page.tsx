import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GlossaryPage } from "../../components/glossary/GlossaryPage";
import { fetchGlossary } from "../../lib/glossary";
import { fetchSiteFeatures } from "../../lib/siteTheme";

export const metadata: Metadata = { title: "Glossary" };
export const dynamic = "force-dynamic";

export default async function Glossary() {
  if (!(await fetchSiteFeatures()).glossary) notFound();
  return <GlossaryPage terms={await fetchGlossary()} />;
}
