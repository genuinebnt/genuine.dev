"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { getDoc, type PostDetail } from "../../lib/api";
import { noteRef, openNote, readStack, writeStack } from "../../lib/noteStack";
import { isLayerOpen } from "../../lib/leaveMotion";
import { useMediaQuery } from "../../lib/phone";
import IconButton from "../ui/IconButton";
import { PostBody } from "./PostBody";

/** Panes need room and a pointer that can aim at a link; a phone and a narrow window keep normal navigation. */
const STACK_QUERY = "(min-width: 1100px) and (hover: hover)";
/** Links in these places open as panes: the article's own text, another pane's text, and the "Linked here" list. */
const NOTE_LINKS = ".px-body a[href], .np-body a[href], .gr-nb a[href]";

// A page opened as a pane is read once per visit; the server answers a changed page on the next visit.
const loaded = new Map<string, Promise<PostDetail | null>>();
function loadNote(path: string): Promise<PostDetail | null> {
  const ref = noteRef(path);
  if (!ref) return Promise.resolve(null);
  let pending = loaded.get(path);
  if (!pending) {
    pending = getDoc(ref.kind, ref.slug).catch(() => null);
    loaded.set(path, pending);
  }
  return pending;
}

function useNote(path: string): PostDetail | null | undefined {
  const [state, setState] = useState<{ path: string; doc: PostDetail | null } | null>(null);
  useEffect(() => {
    let live = true;
    void loadNote(path).then((doc) => live && setState({ path, doc }));
    return () => {
      live = false;
    };
  }, [path]);
  return state?.path === path ? state.doc : undefined;
}

function Pane({ path, index, role, onFocus, onClose }: { path: string; index: number; role: "spine" | "back" | "front"; onFocus: () => void; onClose?: () => void }) {
  const doc = useNote(path);
  const scrollRef = useRef<HTMLDivElement>(null);
  const kind = noteRef(path)?.kind === "wiki" ? "Wiki" : "Writing";
  const title = doc?.title ?? (doc === null ? "Not found" : "…");

  useEffect(() => {
    if (role === "front") scrollRef.current?.focus({ preventScroll: true });
  }, [role, path]);

  if (role === "spine") {
    return (
      <section className="np-pane" data-role="spine" data-note-index={index} aria-label={title}>
        <button type="button" className="np-spine" onClick={onFocus} aria-label={`Back to ${title}`}>
          <span>{title}</span>
        </button>
      </section>
    );
  }
  return (
    <section className="np-pane" data-role={role} data-note-index={index} aria-label={title}>
      <header className="np-head">
        <span className="np-k">
          {kind}
          {doc ? ` · ${doc.reading_min} min` : ""}
        </span>
        <span className="np-sp" />
        <Link className="np-open" href={path}>
          Open as page ↗
        </Link>
        {onClose && (
          <IconButton label="Close note" size="sm" onClick={onClose}>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
              <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" />
            </svg>
          </IconButton>
        )}
      </header>
      <div ref={scrollRef} className="np-scroll" tabIndex={-1}>
        <h2 className="np-title">{title}</h2>
        {doc ? <PostBody lede={doc.summary} html={doc.body_html} /> : doc === null ? <p className="np-miss">This page is not published.</p> : <p className="np-wait">Opening…</p>}
      </div>
    </section>
  );
}

/**
 * Stacked notes on desktop (board 29, M262). A plain click on a link to a post or wiki page, in the article or in a pane,
 * opens that page as a pane beside the one being read; the page itself becomes the first pane. The two newest panes are open
 * and older ones fold to a spine, which brings its pane back when clicked. The URL keeps the stack (`?n=`), so back, reload and
 * a shared link all land on the same panes. A modifier click, a phone and a narrow window navigate as usual.
 */
export function NoteStack({ children }: { children: ReactNode }) {
  const basePath = usePathname();
  const enabled = useMediaQuery(STACK_QUERY);
  const [stack, setStack] = useState<string[]>([]);
  const stackRef = useRef(stack);
  const scrollBefore = useRef<number | null>(null);

  useLayoutEffect(() => {
    stackRef.current = stack;
  }, [stack]);

  useEffect(() => {
    const read = () => setStack(readStack(window.location.search));
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, [basePath]);

  const change = useCallback(
    (next: string[]) => {
      const current = stackRef.current;
      if (next.length === current.length && next.every((path, i) => path === current[i])) return;
      if (current.length === 0) scrollBefore.current = window.scrollY;
      history.pushState(null, "", `${basePath}${writeStack(window.location.search, next)}${window.location.hash}`);
      setStack(next);
    },
    [basePath],
  );

  useEffect(() => {
    if (!enabled) return;
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>(NOTE_LINKS) : null;
      if (!anchor || (anchor.target && anchor.target !== "_self") || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin || !noteRef(url.pathname) || (url.pathname === basePath && url.hash)) return;
      const from = Number(anchor.closest<HTMLElement>("[data-note-index]")?.dataset.noteIndex ?? -1);
      event.preventDefault();
      change(openNote(stackRef.current, from, url.pathname.replace(/\/$/, ""), basePath));
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [enabled, basePath, change]);

  const active = enabled && stack.length > 0;

  useEffect(() => {
    if (active) window.scrollTo({ top: 0 });
    else if (scrollBefore.current !== null) {
      window.scrollTo({ top: scrollBefore.current });
      scrollBefore.current = null;
    }
  }, [active]);

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (isLayerOpen('[role="dialog"], .hc')) return;
      change(stackRef.current.slice(0, -1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, change]);

  if (!active) return <>{children}</>;

  const panes = [basePath, ...stack];
  return (
    <div className="np" data-tile="stacked-notes">
      {panes.map((path, i) => {
        const fromEnd = panes.length - 1 - i;
        const role = fromEnd === 0 ? "front" : fromEnd === 1 ? "back" : "spine";
        return (
          <Pane
            key={path}
            path={path}
            index={i - 1}
            role={role}
            onFocus={() => change(stack.slice(0, i))}
            onClose={i > 0 ? () => change(stack.slice(0, i - 1)) : undefined}
          />
        );
      })}
    </div>
  );
}
