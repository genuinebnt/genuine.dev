import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PostBody } from "../../../components/post/PostBody";
import { getDoc } from "../../../lib/api";
import { formatDay } from "../../../lib/dates";
import { fetchSiteFeatures, fetchSiteWords } from "../../../lib/siteTheme";
import { fetchTils } from "../../../lib/til";
import { typesetFormulas } from "../../../lib/typeset";
import { timed } from "../../../lib/speed/timed";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const note = await getDoc("til", slug);
  return note ? { title: note.title, description: note.summary ?? undefined } : { title: "Not found" };
}

export default timed(async function TilNote({ params }: Params) {
  const { slug } = await params;
  const [features, words] = await Promise.all([fetchSiteFeatures(), fetchSiteWords()]);
  const note = features.til ? await getDoc("til", slug) : null;
  if (!note) notFound();
  const notes = await fetchTils();
  const at = notes.findIndex((entry) => entry.slug === slug);
  // The list is newest first, so the note before this one in time is the one after it in the list.
  const [previous, next] = at < 0 ? [] : [notes[at + 1], notes[at - 1]];
  return (
    <div className="ly-page">
      <article className="sn-one">
        <Link className="k-btn ghost xs" href="/til">
          ← {words.til}
        </Link>
        <h1>{note.title}</h1>
        {note.date && <p className="xt-meta">{formatDay(note.date)}</p>}
        <PostBody lede={null} html={typesetFormulas(note.body_html)} />
        {(previous || next) && (
          <nav className="sn-around" aria-label="Other notes">
            {previous && (
              <Link href={`/til/${previous.slug}`} rel="prev">
                <small>Previous note</small>
                {previous.title}
              </Link>
            )}
            {next && (
              <Link href={`/til/${next.slug}`} rel="next">
                <small>Next note</small>
                {next.title}
              </Link>
            )}
          </nav>
        )}
      </article>
    </div>
  );
});
