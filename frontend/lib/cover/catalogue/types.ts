export const COVER_FAMILIES = ["rust", "dist", "sec", "db", "sys", "cmp", "alg", "ds", "hash", "conc", "test"] as const;
export type CoverFamily = (typeof COVER_FAMILIES)[number];

export const FAMILY_LABELS: Record<CoverFamily, string> = {
  rust: "Rust",
  dist: "Distributed",
  sec: "Security",
  db: "Databases",
  sys: "Systems",
  cmp: "Compilers",
  alg: "Algorithms",
  ds: "Data structures",
  hash: "Hashing",
  conc: "Concurrency",
  test: "Testing",
};

export type CoverVariant = {
  id: string;
  family: CoverFamily;
  /** Sub-group inside the family, e.g. "Binary exploitation". */
  group: string;
  label: string;
  /** What the animation shows, in the words the AI prompt uses. */
  idea: string;
  /** Lower-case concept keywords; any appearing in an article makes this animation a suggestion. */
  terms: string[];
};

/** Builds a catalogue row for one family and group. */
export const variant = (family: CoverFamily, group: string) => (id: string, label: string, idea: string, terms: string[]): CoverVariant => ({ id, family, group, label, idea, terms });
