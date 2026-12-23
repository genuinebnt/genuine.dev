/** "1 post", "14 posts", "1,204 posts"; `many` for a word that takes more than an s ("reply", "replies"). */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;
}
