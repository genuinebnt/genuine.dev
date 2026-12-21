import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PostBody } from "../../../components/post/PostBody";
import { getDoc } from "../../../lib/api";
import { fetchSiteFeatures, fetchSiteWords } from "../../../lib/siteTheme";
import { tilDay } from "../../../lib/til";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const note = await getDoc("til", slug);
  return note ? { title: note.title, description: note.summary ?? undefined } : { title: "Not found" };
}

export default async function TilNote({ params }: Params) {
  const { slug } = await params;
  const [features, words] = await Promise.all([fetchSiteFeatures(), fetchSiteWords()]);
  const note = features.til ? await getDoc("til", slug) : null;
  if (!note) notFound();
  return (
    <div className="ly-page">
      <article className="fd til-note">
        <Link className="k-cap" href="/til">
          ← {words.til}
        </Link>
        <h1>{note.title}</h1>
        <span className="k-cap">{tilDay(note.date)}</span>
        <PostBody lede={null} html={note.body_html} />
      </article>
    </div>
  );
}
