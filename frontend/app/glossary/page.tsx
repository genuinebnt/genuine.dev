import type { Metadata } from "next";
import { GlossaryPage } from "../../components/glossary/GlossaryPage";
import { fetchGlossary } from "../../lib/glossary";

export const metadata: Metadata = { title: "Glossary" };
export const dynamic = "force-dynamic";

export default async function Glossary() {
  return <GlossaryPage terms={await fetchGlossary()} />;
}
