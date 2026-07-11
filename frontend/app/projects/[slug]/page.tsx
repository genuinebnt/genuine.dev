import { redirect } from "next/navigation";
import { getDoc } from "../../../lib/api";
import { portfolioRedirectPath } from "../../../lib/projects";
import { fetchTopicColors } from "../../../lib/siteTheme";
import DocArticle from "../../../components/DocArticle";
import AdminDraftDoc from "../../../components/AdminDraftDoc";

export const dynamic = "force-dynamic";

export default async function Project({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const redirectTo = portfolioRedirectPath(slug);
  if (redirectTo) redirect(redirectTo);

  const [doc, topicColors] = await Promise.all([getDoc("projects", slug), fetchTopicColors()]);
  // A draft 404s for the public; an admin previews it in place via AdminDraftDoc.
  if (!doc) return <AdminDraftDoc slug={slug} kind="projects" />;
  // Projects have no post TOC rail; a converted case study brings its own hero.
  return (
    <DocArticle
      doc={doc}
      meta={false}
      topicColors={Object.fromEntries(topicColors.map((t) => [t.key, t.color]))}
    />
  );
}
