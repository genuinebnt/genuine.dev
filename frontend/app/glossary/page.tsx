import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExtrasNumeralView } from "../../components/extras/ExtrasNumeralView";
import { ExtrasPage } from "../../components/extras/ExtrasPage";
import { GlossaryShelf } from "../../components/glossary/GlossaryShelf";
import { fetchAppearances, fetchGlossary } from "../../lib/glossary";
import { fetchSiteFeatures } from "../../lib/siteTheme";
import { fetchTopics, topicInk } from "../../lib/topic";
import { timed } from "../../lib/speed/timed";

export const metadata: Metadata = { title: "Glossary" };
export const dynamic = "force-dynamic";

export default timed(async function Glossary() {
  if (!(await fetchSiteFeatures()).glossary) notFound();
  const [terms, appearances, topics] = await Promise.all([fetchGlossary(), fetchAppearances(), fetchTopics()]);
  return (
    <ExtrasPage
      page="glossary"
      eyebrow="Glossary"
      title="Terms, defined once"
      colour="var(--vio)"
      aside={<ExtrasNumeralView value={terms.length} unit={terms.length === 1 ? "term" : "terms"} />}
    >
      <GlossaryShelf terms={terms} appearances={appearances} topicInks={Object.fromEntries(topics.map((topic) => [topic.key, topicInk(topic)]))} />
    </ExtrasPage>
  );
});
