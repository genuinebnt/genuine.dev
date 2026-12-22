import { typeaheadIndex } from "./select";

/**
 * The item a key moves to in a menu of `labels`, from `current` (-1 when none has the focus): arrows go round, Home and End
 * go to the ends, and a letter goes to the next item starting with it. Null when a menu does not take the key.
 */
export function menuTarget(key: string, current: number, labels: readonly string[]): number | null {
    const count = labels.length;
    if (count === 0) return null;
    if (key === "ArrowDown") return (current + 1) % count;
    if (key === "ArrowUp") return current <= 0 ? count - 1 : current - 1;
    if (key === "Home") return 0;
    if (key === "End") return count - 1;
    if (key.length !== 1 || !key.trim()) return null;
    // A leading mark ("✦ Ask", "# Link") is not what the writer types.
    const options = labels.map((label) => ({ value: label, label: label.replace(/^[^\p{L}\p{N}]+/u, "") }));
    const at = typeaheadIndex(options, key, current);
    return at < 0 ? null : at;
}
