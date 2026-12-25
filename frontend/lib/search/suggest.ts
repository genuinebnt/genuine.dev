/**
 * Pure logic behind the shared Typeahead: ranking a local list, marking the matched
 * letters, and the per-field recent-search history.
 */
import { TypeaheadIndex, normalize, wordsOf } from "./typeahead";

export interface Suggestion {
  /** What the field takes when this suggestion is accepted. */
  value: string;
  /** Shown, with the typed words marked. Defaults to `value`. */
  label?: string;
  /** Muted text after the label (a topic, a kind, a count). */
  detail?: string;
  /** Extra words that find this suggestion without being shown. */
  keywords?: string[];
  /** A heading shown over the first of a run of suggestions that share it. */
  group?: string;
  /** What taking it does, for one that is not text for the field. */
  take?: () => void;
}

export interface LabelPart {
  text: string;
  hit: boolean;
}

/** Splits `text` so the stretches matching a typed word (case-insensitive, prefix or inside) can be marked. */
export function highlightParts(text: string, query: string): LabelPart[] {
  const words = wordsOf(query).filter((word) => word.length > 0);
  const lower = text.toLowerCase();
  const marked = new Array<boolean>(text.length).fill(false);
  // Accents are stripped for matching only when that keeps the string the same length.
  const haystack = normalize(text).length === text.length ? normalize(text) : lower;
  for (const word of words) {
    for (let at = haystack.indexOf(word); at >= 0; at = haystack.indexOf(word, at + word.length)) {
      marked.fill(true, at, at + word.length);
    }
  }
  const parts: LabelPart[] = [];
  for (let i = 0; i < text.length; i++) {
    const last = parts[parts.length - 1];
    if (last && last.hit === marked[i]) last.text += text[i];
    else parts.push({ text: text[i], hit: marked[i] });
  }
  return parts;
}

/** Everything the list holds when nothing is typed, otherwise the best matches (prefix and typo tolerant). */
export function rankSuggestions(items: Suggestion[], query: string, limit = 8): Suggestion[] {
  if (!query.trim()) return items.slice(0, limit);
  const index = indexFor(items);
  return index.search(query, limit).flatMap((hit) => items[Number(hit.id)] ?? []);
}

const indexes = new WeakMap<Suggestion[], TypeaheadIndex>();

/** One index per list instance, so a component that keeps its list stable never rebuilds it per keystroke. */
function indexFor(items: Suggestion[]): TypeaheadIndex {
  let index = indexes.get(items);
  if (!index) {
    index = new TypeaheadIndex(items.map((item, at) => ({ id: String(at), title: item.label ?? item.value, tags: item.keywords ?? (item.detail ? [item.detail] : []) })));
    indexes.set(items, index);
  }
  return index;
}
