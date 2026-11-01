/** Avatar colours, picked by name so one commenter keeps one colour. */
const AVATAR_COLORS = ["var(--fnc)", "var(--vio)", "var(--acc)", "var(--grn)", "var(--warn)"];

export function avatarColor(name: string): string {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

/** "Maya Kim" → "MK", "Maya" → "MA". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}
