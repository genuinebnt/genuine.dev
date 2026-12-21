import { describe, expect, it } from "vitest";
import { createLayerStack, type LayerHost } from "./layerHistory";

/** A browser history with Next-style state on every entry, enough to tell pushes from pops. */
function fakeBrowser() {
    const entries: Array<Record<string, unknown> | null> = [{ __NA: true, url: "/a" }];
    let at = 0;
    let listener: (state: unknown) => void = () => {};
    const pending: Array<() => void> = [];
    const host: LayerHost = {
        state: () => entries[at],
        push: (state) => { entries.splice(at + 1); entries.push(state); at += 1; },
        replace: (state) => { entries[at] = state; },
        go: (delta) => { pending.push(() => { at += delta; listener(entries[at]); }); },
        onPop: (next) => { listener = next; },
    };
    return {
        host,
        /** Runs the traversals the stack asked for, as the browser would a task later. */
        flush: () => { while (pending.length) pending.shift()!(); },
        /** The reader presses Back. */
        back: () => { at -= 1; listener(entries[at]); },
        /** Next's router pushes another page. */
        navigate: (url: string) => { entries.splice(at + 1); entries.push({ __NA: true, url }); at += 1; },
        depth: () => at,
        page: () => (entries[at] as { url?: string })?.url,
    };
}

describe("layer history", () => {
    it("pushes one entry per layer and closes the top layer on Back", () => {
        const browser = fakeBrowser();
        const stack = createLayerStack(browser.host);
        const closed: string[] = [];
        stack.openLayer(() => closed.push("sheet"));
        stack.openLayer(() => closed.push("lightbox"));
        expect(browser.depth()).toBe(2);
        browser.back();
        expect(closed).toEqual(["lightbox"]);
        browser.back();
        expect(closed).toEqual(["lightbox", "sheet"]);
        expect(browser.depth()).toBe(0);
    });

    it("keeps the page's own state on the entry a layer pushes", () => {
        const browser = fakeBrowser();
        createLayerStack(browser.host).openLayer(() => {});
        expect(browser.host.state()).toMatchObject({ __NA: true, url: "/a" });
    });

    it("pops its own entry when the layer closes some other way, without closing anything twice", async () => {
        const browser = fakeBrowser();
        const stack = createLayerStack(browser.host);
        let closes = 0;
        const handle = stack.openLayer(() => { closes += 1; });
        handle.release();
        await Promise.resolve();
        browser.flush();
        expect(browser.depth()).toBe(0);
        expect(closes).toBe(0);
        expect(stack.openCount()).toBe(0);
    });

    it("keeps the entry when a layer closes and reopens in the same tick", async () => {
        const browser = fakeBrowser();
        const stack = createLayerStack(browser.host);
        const handle = stack.openLayer(() => {});
        handle.release();
        expect(handle.revive()).toBe(true);
        await Promise.resolve();
        browser.flush();
        expect(browser.depth()).toBe(1);
        expect(stack.openCount()).toBe(1);
    });

    it("skips the ghost a layer left behind when the page navigated while it was open", async () => {
        const browser = fakeBrowser();
        const stack = createLayerStack(browser.host);
        const handle = stack.openLayer(() => {});
        browser.navigate("/b");
        handle.release();
        await Promise.resolve();
        browser.flush();
        expect(browser.page()).toBe("/b");
        browser.back();
        browser.flush();
        expect(browser.page()).toBe("/a");
        expect(browser.depth()).toBe(0);
    });

    it("leaves a ghost for a layer closed out of order and skips it on the way back", async () => {
        const browser = fakeBrowser();
        const stack = createLayerStack(browser.host);
        const closed: string[] = [];
        const lower = stack.openLayer(() => closed.push("lower"));
        stack.openLayer(() => closed.push("upper"));
        lower.release();
        await Promise.resolve();
        browser.flush();
        browser.back();
        browser.flush();
        expect(closed).toEqual(["upper"]);
        expect(browser.depth()).toBe(0);
    });

    it("closes every layer and resolves after the entries are popped, so a navigation can follow", async () => {
        const browser = fakeBrowser();
        const stack = createLayerStack(browser.host);
        const closed: string[] = [];
        stack.openLayer(() => closed.push("sheet"));
        stack.openLayer(() => closed.push("palette"));
        const done = stack.closeAllLayers();
        expect(closed).toEqual(["palette", "sheet"]);
        browser.flush();
        await done;
        expect(browser.depth()).toBe(0);
    });

    it("resolves a dismissed layer only after its entry is popped, and never closes it again", async () => {
        const browser = fakeBrowser();
        const stack = createLayerStack(browser.host);
        let closes = 0;
        const handle = stack.openLayer(() => { closes += 1; });
        let popped = false;
        const done = handle.dismiss().then(() => { popped = true; });
        await Promise.resolve();
        expect(popped).toBe(false);
        browser.flush();
        await done;
        expect(browser.depth()).toBe(0);
        expect(closes).toBe(0);
    });

    it("drops a layer marker left by a reload instead of skipping past the page", () => {
        const browser = fakeBrowser();
        browser.host.push({ __NA: true, url: "/a", __layer: 7 });
        const closed: string[] = [];
        createLayerStack(browser.host).openLayer(() => closed.push("sheet"));
        browser.back();
        browser.flush();
        expect(closed).toEqual(["sheet"]);
        expect(browser.depth()).toBe(1);
    });
});
