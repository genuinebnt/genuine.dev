import { describe, expect, it } from "vitest";
import { createLayerStack, type LayerHost } from "./layerHistory";

/** A browser history with Next-style state on every entry, enough to tell pushes from pops. */
function fakeBrowser() {
    const entries: Array<Record<string, unknown> | null> = [{ __NA: true, url: "/a" }];
    let at = 0;
    let listener: (state: unknown) => void = () => {};
    const pending: Array<() => void> = [];
    let held = false;
    const host: LayerHost = {
        state: () => entries[at],
        push: (state) => { entries.splice(at + 1); entries.push(state); at += 1; },
        replace: (state) => { entries[at] = state; },
        go: (delta) => { pending.push(() => { at += delta; listener(entries[at]); }); },
        onPop: (next) => { listener = next; },
        holdScroll: (next) => { held = next; },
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
        scrollHeld: () => held,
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

    it("lets a choice made in a layer change the address only once the layer's entry is gone", async () => {
        const browser = fakeBrowser();
        const stack = createLayerStack(browser.host);
        const seen: number[] = [];
        const menu = stack.openLayer(() => {});
        const left = menu.leave().then(() => seen.push(browser.depth()));
        await Promise.resolve();
        expect(seen).toEqual([]);
        browser.flush();
        await left;
        expect(seen).toEqual([0]);
        // Already closed: nothing to wait for, and no second pop.
        await menu.leave();
        browser.flush();
        expect(browser.depth()).toBe(0);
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

    it("closes only the top layer, and resolves only once its entry is popped", async () => {
        const browser = fakeBrowser();
        const stack = createLayerStack(browser.host);
        const closed: string[] = [];
        stack.openLayer(() => closed.push("contents"));
        const upper = stack.openLayer(() => {
            closed.push("answer");
            // The owner's own cleanup, which runs as the layer closes, must not pop a second entry.
            upper.release();
        });
        let popped = false;
        const done = stack.closeTopLayer().then(() => { popped = true; });
        await Promise.resolve();
        expect(closed).toEqual(["answer"]);
        expect(popped).toBe(false);
        browser.flush();
        await done;
        expect(browser.depth()).toBe(1);
        expect(stack.openCount()).toBe(1);
    });

    it("keeps what a choice made inside a layer writes to the address, because the layer's entry is gone first", async () => {
        const browser = fakeBrowser();
        const stack = createLayerStack(browser.host);
        stack.openLayer(() => {});
        const done = stack.closeTopLayer().then(() => browser.host.replace({ __NA: true, url: "/a#section" }));
        browser.flush();
        await done;
        browser.flush();
        expect(browser.page()).toBe("/a#section");
        expect(browser.depth()).toBe(0);
    });

    it("holds the page's scroll until the last layer's entry is popped", () => {
        const browser = fakeBrowser();
        const stack = createLayerStack(browser.host);
        stack.openLayer(() => {});
        stack.openLayer(() => {});
        browser.back();
        expect(browser.scrollHeld()).toBe(true);
        browser.back();
        expect(browser.scrollHeld()).toBe(false);
    });

    it("gives the scroll back on the page a link inside a layer opened, though that layer's entry stays behind", async () => {
        const browser = fakeBrowser();
        const stack = createLayerStack(browser.host);
        const handle = stack.openLayer(() => {});
        browser.navigate("/b");
        handle.release();
        await Promise.resolve();
        expect(browser.scrollHeld()).toBe(false);
    });

    it("steps over the ghost of a layer closed out of order when the one above it closes itself", async () => {
        const browser = fakeBrowser();
        const stack = createLayerStack(browser.host);
        const panel = stack.openLayer(() => {});
        const sheet = stack.openLayer(() => {});
        panel.release();
        await Promise.resolve();
        sheet.release();
        await Promise.resolve();
        browser.flush();
        expect(browser.depth()).toBe(0);
        expect(browser.scrollHeld()).toBe(false);
    });

    it("pops two layers closed together without going past the page", async () => {
        const browser = fakeBrowser();
        const stack = createLayerStack(browser.host);
        const lower = stack.openLayer(() => {});
        const upper = stack.openLayer(() => {});
        lower.release();
        upper.release();
        await Promise.resolve();
        browser.flush();
        expect(browser.depth()).toBe(0);
    });

    it("gives a layer opened while another one's entry is on its way out an entry of its own on the page", async () => {
        const browser = fakeBrowser();
        const stack = createLayerStack(browser.host);
        const dialog = stack.openLayer(() => {});
        dialog.release();
        await Promise.resolve();
        let closed = false;
        stack.openLayer(() => { closed = true; });
        browser.flush();
        expect(browser.depth()).toBe(1);
        browser.back();
        expect(closed).toBe(true);
        expect(browser.page()).toBe("/a");
        expect(browser.depth()).toBe(0);
    });

    it("waits for an entry that is already on its way out before a navigation may follow", async () => {
        const browser = fakeBrowser();
        const stack = createLayerStack(browser.host);
        stack.openLayer(() => {}).release();
        await Promise.resolve();
        const done = stack.closeAllLayers().then(() => browser.navigate("/b"));
        await Promise.resolve();
        expect(browser.page()).toBe("/a");
        browser.flush();
        await done;
        expect(browser.page()).toBe("/b");
        expect(browser.depth()).toBe(1);
    });

    it("resolves at once when nothing is open", async () => {
        const browser = fakeBrowser();
        await createLayerStack(browser.host).closeTopLayer();
        expect(browser.depth()).toBe(0);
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
