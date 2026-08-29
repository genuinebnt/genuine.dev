import { notFound } from "next/navigation";
import { getDoc, getPosts } from "../lib/api";
import HomePage from "../components/HomePage";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [doc, posts] = await Promise.all([getDoc("pages", "home"), getPosts()]);

  if (!doc) notFound();

  return <HomePage doc={doc} posts={posts} />;
}
