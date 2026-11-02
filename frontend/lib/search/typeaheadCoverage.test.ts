import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Every search or filter field on the site is the shared `<Typeahead>`. A raw `<input>` that looks like a search
 * field (type="search", or a placeholder/label saying search, filter, find) fails here, so a new bar can't skip
 * the suggestions. Fields still waiting to be converted are listed in PENDING; the list only ever shrinks.
 */
const ROOT = join(__dirname, "..", "..");
const PENDING = new Set([
    "components/graph/GraphWorkspace.tsx",
    "components/wiki/WikiShelf.tsx",
    "components/wiki/WikiRail.tsx",
    "components/discover/DiscoverRail.tsx",
    "components/home/LatestPosts.tsx",
    "components/topic/TopicView.tsx",
    "components/writing/WritingPage.tsx",
    "components/admin/library/LibraryBoard.tsx",
    "components/admin/settings/SettingsFrame.tsx",
    "components/editor/LeftPanels.tsx",
    "components/editor/Dialogs.tsx",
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

    it("uses <Typeahead> instead of a raw input outside the pending list", () => {
        expect(offenders.filter(({ file }) => !PENDING.has(file)).map(({ file }) => file)).toEqual([]);
    });

    it("keeps PENDING honest: a converted file leaves the list", () => {
        const stale = [...PENDING].filter((file) => !offenders.some((o) => o.file === file));
        expect(stale).toEqual([]);
    });
});
