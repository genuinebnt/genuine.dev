/**
 * One history entry per open layer (sheet, dialog, lightbox, ⌘K), so a phone's Back closes the top
 * layer instead of leaving the page, and the layer's own ✕ pops the entry it pushed.
 *
 * Every overlay goes through `useLayer` (React) or `openLayer` (plain DOM). Nothing else may listen
 * to `popstate` to close something.
 *
 * Entries a layer leaves behind (the page navigated while it was open, or layers closed out of order)
 * are "ghosts": same URL, a layer marker in `history.state`. Back lands on one, finds no layer for it
 * and steps back once more, so the reader never sees a Back press that does nothing.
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
}

interface Layer {
    readonly id: number;
    readonly close: () => void;
    /** `closing` is a layer whose owner closed it; it is settled on a microtask so a close-and-reopen in one tick keeps its entry. */
    status: "open" | "closing" | "gone";
}

export interface LayerHandle {
    /** Called when the owner closes the layer (✕, Escape, scrim, route change). */
    release: () => void;
    /** Takes back a layer released in the same tick (React's strict-mode effect replay). */
    revive: () => boolean;
    /**
     * Pops the layer's entry now and resolves once the browser has done it. Await it before a
     * navigation made from inside the layer, so the pop cannot land on the page navigated to.
     */
    dismiss: () => Promise<void>;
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

    function runSettled() {
        if (ownTraversals > 0) return;
        const waiting = settled;
        settled = [];
        for (const resume of waiting) resume();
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
        if (ownTraversals > 0) {
            ownTraversals -= 1;
            runSettled();
            return;
        }
        const landedOn = layerIdOf(landedState);
        // Back left every layer above the entry it landed on; close them top-down.
        while (stack.length > 0 && stack[stack.length - 1].id !== landedOn) {
            const top = stack[stack.length - 1];
            retire(top);
            top.close();
        }
        const landedOnGhost = landedOn !== null && !stack.some((layer) => layer.id === landedOn);
        if (landedOnGhost) ownTraversal(-1);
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
    }

    function openLayer(close: () => void): LayerHandle {
        install();
        const layer: Layer = { id: nextId++, close, status: "open" };
        stack.push(layer);
        host.push({ ...plainState(host.state()), [STATE_KEY]: layer.id });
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
            dismiss() {
                if (layer.status === "gone") return Promise.resolve();
                const onItsEntry = layerIdOf(host.state()) === layer.id;
                retire(layer);
                if (!onItsEntry) return Promise.resolve();
                return new Promise((resolve) => {
                    settled.push(resolve);
                    ownTraversal(-1);
                });
            },
        };
    }

    /**
     * Closes every open layer and resolves once the browser has finished popping their entries, so a
     * navigation started right after cannot race the pop and land back on the page it left.
     */
    function closeAllLayers(): Promise<void> {
        const layers = [...stack].reverse();
        // The layers' entries sit on top of the page's own, one each, as long as the reader is still on the page that opened them.
        const entriesToPop = layerIdOf(host.state()) === null ? 0 : layers.length;
        for (const layer of layers) {
            retire(layer);
            layer.close();
        }
        if (entriesToPop === 0) return Promise.resolve();
        return new Promise((resolve) => {
            settled.push(resolve);
            ownTraversal(-entriesToPop);
        });
    }

    return { openLayer, closeAllLayers, openCount: () => stack.length };
}

/** The browser's real history. Next's router owns `history.state`, so a layer's entry keeps whatever it holds. */
const browserHost: LayerHost = {
    state: () => window.history.state,
    push: (state) => window.history.pushState(state, ""),
    replace: (state) => window.history.replaceState(state, ""),
    go: (delta) => window.history.go(delta),
    onPop: (listener) => window.addEventListener("popstate", (event) => listener(event.state)),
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

/** Close every open layer, then resolve; await it before a `router.push` made from inside a layer. */
export function closeAllLayers(): Promise<void> {
    return layers().closeAllLayers();
}
