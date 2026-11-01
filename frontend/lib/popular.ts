import { API } from "./api";

/** A post on the "Most read" list. `share` is its views over the top post's (1 for #1):
 *  the API never exposes raw counts. */
export type PopularPost = {
  slug: string;
  title: string;
  topic: string | null;
  href: string;
  rank: number;
  share: number;
};

/** The most-read published posts over the last `days`. Empty when the API is unreachable. */
export async function fetchPopular(days = 30, limit = 3): Promise<PopularPost[]> {
  try {
    const res = await fetch(`${API}/api/popular?days=${days}&limit=${limit}`, { cache: "no-store" });
    if (!res.ok) return [];
    return (await res.json()) as PopularPost[];
  } catch {
    return [];
  }
}
