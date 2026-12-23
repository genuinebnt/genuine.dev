import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Every search or filter field on the site is the shared `<Typeahead>`. A raw `<input>` that looks like a search
 * field (type="search", or a placeholder/label saying search, filter, find) fails here, so a new bar can't skip
 * the suggestions. The few fields that filter in place instead of suggesting are in EXEMPT, each with its reason.
 */
const ROOT = join(__dirname, "..", "..");
const EXEMPT = new Map([
    ["components/editor/FindPanel.tsx", "Find / Replace inside the open document: matches are highlighted in the text, not listed"],
    ["components/editor/codebase/ReplacePanel.tsx", "Find and replace in the project: the hits are listed with the change drawn in place, which is the suggestion list"],
    ["components/editor/Dialogs.tsx", "the insert popover narrows its own block grid with a ranking that marks matches in place"],
    ["components/admin/settings/SettingsIndex.tsx", "the phone's Settings list narrows in place, and single settings join it: the list is the suggestions"],
    ["components/search/ActionPanel.tsx", "⌘K's actions narrow in place: the list over the box is the suggestions"],
]);

function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return sourceFiles(path);
        return path.endsWith(".tsx") ? [path] : [];
    });
}

const SEARCHY = /type="search"|(?:placeholder|aria-label)=["{`][^"}`]*\b(?:search|filter|find)\b/i;

function rawSearchInputs(source: string): number {
    return [...source.matchAll(/<input\b(?:=>|[^>])*?\/?>/gs)].filter((tag) => SEARCHY.test(tag[0])).length;
}

describe("search fields", () => {
    const offenders = sourceFiles(join(ROOT, "components"))
        .concat(sourceFiles(join(ROOT, "app")))
        .map((file) => ({ file: relative(ROOT, file), count: rawSearchInputs(readFileSync(file, "utf8")) }))
        .filter(({ count }) => count > 0);

    it("uses <Typeahead> instead of a raw input outside the exempt list", () => {
        expect(offenders.filter(({ file }) => !EXEMPT.has(file)).map(({ file }) => file)).toEqual([]);
    });

    it("keeps EXEMPT honest: a file with no raw search field leaves the list", () => {
        const stale = [...EXEMPT.keys()].filter((file) => !offenders.some((o) => o.file === file));
        expect(stale).toEqual([]);
    });
});
