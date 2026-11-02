import type { GraphNode, PostItem, WikiBook } from "../api";
import { postTags } from "../metadata";
import type { TopicRailEntry } from "../topicPage";
import type { Suggestion } from "./suggest";

/** Post titles, found also by their tags. Memoize the result: the list identity keys the ranking index. */
export function postSuggestions(posts: PostItem[]): Suggestion[] {
  return posts.map((post) => ({ value: post.title, keywords: postTags(post.metadata) }));
}

/** Book titles and every page title (shown with its book). */
export function wikiSuggestions(books: WikiBook[]): Suggestion[] {
  return books.flatMap((book) => [
    { value: book.title, detail: "book" },
    ...book.pages.map((page) => ({ value: page.title, detail: book.title })),
  ]);
}

export function topicSuggestions(rail: TopicRailEntry[]): Suggestion[] {
  return rail.flatMap((entry) => [{ value: entry.label, keywords: entry.tags }, ...entry.tags.map((tag) => ({ value: `#${tag}`, detail: entry.label }))]);
}

export function graphNodeSuggestions(nodes: GraphNode[]): Suggestion[] {
  return nodes.map((node) => ({ value: node.title, detail: node.topic || undefined, keywords: node.tags }));
}
