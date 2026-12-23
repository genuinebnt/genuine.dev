/**
 * One history entry per open layer (sheet, dialog, lightbox, ⌘K), so a phone's Back closes the top
 * layer instead of leaving the page, and the layer's own ✕ pops the entry it pushed.
 *
 * Every overlay goes through `useLayer` (React) or `openLayer` (plain DOM). Nothing else may listen
 * to `popstate` to close something.
 *
 * Entries a layer leaves behind (the page navigated while it was open, or layers closed out of order)
 * are "ghosts": same URL, a layer marker in `history.state`. Whoever lands on one, the reader or a layer
 * popping its own entry, steps back once more, so no Back press does nothing.
 */

/** Where a layer's id lives in `history.state`; the rest of the state belongs to Next's router. */
const STATE_KEY = "__layer";

/** What the stack needs from the browser; a seam so the rules can be tested without one. */
export interface LayerHost {
    readonly state: () => unknown;
    readonly push: (state: Record<string, unknown>) => void;
    readonly replace: (state: Record<string, unknown>) => void;
    readonly go: (delta: number) => void;
    readonly onPop: (listener: (state: unknown) => void) => void;
    /** While true, popping back to the entry now current leaves the page scrolled where it is. */
    readonly holdScroll: (held: boolean) => void;
}

interface Layer {
    readonly id: number;
    readonly close: () => void;
    /** `closing` is a layer whose owner closed it; it is settled on a microtask so a close-and-reopen in one tick keeps its entry. */
    status: "open" | "closing" | "gone";
    /** Its entry is in the history; false while an earlier layer's entry is still on its way out. */
    pushed: boolean;
}

export interface LayerHandle {
    /** Called when the owner closes the layer (✕, Escape, scrim, route change). */
    release: () => void;
    /** Takes back a layer released in the same tick (React's strict-mode effect replay). */
    revive: () => boolean;
    /** Closes this layer and resolves once its entry is out of the history, for a choice made in it that navigates. */
    leave: () => Promise<void>;
}

function layerIdOf(state: unknown): number | null {
    if (typeof state !== "object" || state === null) return null;
    const id = (state as Record<string, unknown>)[STATE_KEY];
    return typeof id === "number" ? id : null;
}

function plainState(state: unknown): Record<string, unknown> {
    return typeof state === "object" && state !== null ? { ...(state as Record<string, unknown>) } : {};
}

export function createLayerStack(host: LayerHost) {
    const stack: Layer[] = [];
    let nextId = 1;
    /** Traversals we started ourselves; their popstate is not the reader pressing Back. */
    let ownTraversals = 0;
    let installed = false;
    let settled: Array<() => void> = [];

    /** The page scrolls as usual again once no layer holds an entry over it, popped or left behind by a navigation. */
    function releaseScroll() {
        if (stack.length === 0 && ownTraversals === 0) host.holdScroll(false);
    }

    function runSettled() {
        const waiting = settled;
        settled = [];
        for (const resume of waiting) resume();
    }

    /** Resolves once no pop of ours is on its way, so whatever goes into the history next lands on the right entry. */
    function traversalsDone(): Promise<void> {
        return ownTraversals === 0 ? Promise.resolve() : new Promise((resolve) => settled.push(resolve));
    }

    function pushEntry(layer: Layer) {
        if (layer.status === "gone") return;
        layer.pushed = true;
        host.push({ ...plainState(host.state()), [STATE_KEY]: layer.id });
    }

    function ownTraversal(delta: number) {
        ownTraversals += 1;
        host.go(delta);
    }

    function retire(layer: Layer) {
        layer.status = "gone";
        const at = stack.indexOf(layer);
        if (at >= 0) stack.splice(at, 1);
    }

    function onPop(landedState: unknown) {
        const landedOn = layerIdOf(landedState);
        const own = ownTraversals > 0;
        if (own) ownTraversals -= 1;
        // Back left every layer above the entry it landed on; close them top-down.
        while (!own && stack.length > 0 && stack[stack.length - 1].id !== landedOn) {
            const top = stack[stack.length - 1];
            retire(top);
            top.close();
        }
        const landedOnGhost = landedOn !== null && !stack.some((layer) => layer.id === landedOn);
        // A traversal still on its way leaves the ghost by itself.
        if (landedOnGhost && ownTraversals === 0) ownTraversal(-1);
        releaseScroll();
        if (ownTraversals === 0) runSettled();
    }

    function install() {
        if (installed) return;
        installed = true;
        // A reload keeps `history.state`: drop a layer marker that has no layer left to own it.
        if (layerIdOf(host.state()) !== null) {
            const { [STATE_KEY]: _ghost, ...rest } = plainState(host.state());
            host.replace(rest);
        }
        host.onPop(onPop);
    }

    function settle(layer: Layer) {
        if (layer.status !== "closing") return;
        const onItsEntry = layerIdOf(host.state()) === layer.id;
        retire(layer);
        if (onItsEntry) ownTraversal(-1);
        releaseScroll();
    }

    function openLayer(close: () => void): LayerHandle {
        install();
        const layer: Layer = { id: nextId++, close, status: "open", pushed: false };
        // The layer's entry is the same page, so popping it must not put the page back where it was when the layer opened.
        host.holdScroll(true);
        stack.push(layer);
        // Pushed over an entry that is on its way out, the layer's own entry would be the one that gets popped.
        if (ownTraversals === 0) pushEntry(layer);
        else settled.push(() => pushEntry(layer));
        return {
            release() {
                if (layer.status !== "open") return;
                layer.status = "closing";
                queueMicrotask(() => settle(layer));
            },
            revive() {
                if (layer.status !== "closing") return false;
                layer.status = "open";
                return true;
            },
            leave: () => (layer.status === "open" ? popLayer(layer) : Promise.resolve()),
        };
    }

    function popLayer(layer: Layer): Promise<void> {
        const onItsEntry = layerIdOf(host.state()) === layer.id;
        retire(layer);
        layer.close();
        if (!onItsEntry) {
            releaseScroll();
            return traversalsDone();
        }
        return new Promise((resolve) => {
            settled.push(resolve);
            ownTraversal(-1);
        });
    }

    /** Closes the top layer and resolves once the browser has popped its entry. */
    function closeTopLayer(): Promise<void> {
        const top = stack.at(-1);
        return top ? popLayer(top) : Promise.resolve();
    }

    /**
     * Closes every open layer and resolves once the browser has finished popping their entries, so a
     * navigation started right after cannot race the pop and land back on the page it left.
     */
    function closeAllLayers(): Promise<void> {
        const layers = [...stack].reverse();
        // The layers' entries sit on top of the page's own, one each, as long as the reader is still on the page that opened them.
        const entriesToPop = layerIdOf(host.state()) === null ? 0 : layers.filter((layer) => layer.pushed).length;
        for (const layer of layers) {
            retire(layer);
            layer.close();
        }
        if (entriesToPop === 0) {
            releaseScroll();
            return traversalsDone();
        }
        return new Promise((resolve) => {
            settled.push(resolve);
            ownTraversal(-entriesToPop);
        });
    }

    return { openLayer, closeTopLayer, closeAllLayers, openCount: () => stack.length };
}

let scrollRelease: number | undefined;
/** The browser's real history. Next's router owns `history.state`, so a layer's entry keeps whatever it holds. */
const browserHost: LayerHost = {
    state: () => window.history.state,
    push: (state) => window.history.pushState(state, ""),
    replace: (state) => window.history.replaceState(state, ""),
    go: (delta) => window.history.go(delta),
    onPop: (listener) => window.addEventListener("popstate", (event) => listener(event.state)),
    holdScroll: (held) => {
        const { history } = window;
        window.clearTimeout(scrollRelease);
        if (held) history.scrollRestoration = "manual";
        // The browser restores just after `popstate`, so handing the scroll back has to wait for that to pass.
        else scrollRelease = window.setTimeout(() => (history.scrollRestoration = "auto"));
    },
};

let browserStack: ReturnType<typeof createLayerStack> | null = null;
function layers() {
    browserStack ??= createLayerStack(browserHost);
    return browserStack;
}

/** For overlays built outside React (the image lightbox): returns the handle to release when it closes. */
export function openLayer(close: () => void): LayerHandle {
    return layers().openLayer(close);
}

/**
 * Close the layer on top, then resolve. What is chosen inside a layer (a link, a section, a command) runs after this: run before, it
 * would push its own entry and the layer would then pop that one instead of its own.
 */
export function closeTopLayer(): Promise<void> {
    return layers().closeTopLayer();
}

/** Close every open layer, then resolve; await it before a `router.push` made from inside a layer. */
export function closeAllLayers(): Promise<void> {
    return layers().closeAllLayers();
}
