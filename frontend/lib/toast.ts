/**
 * Site-wide notices in the corner ("Saved", "Moved to trash · Undo"). Any client code calls
 * `showToast`; `ToastHost` renders the stack. Ported from anneal's toast stack. The editor keeps
 * its own list until it moves over.
 */
export type Toast = {
  id: number;
  tone: "ok" | "info" | "error";
  text: string;
  detail?: string;
  /** The one thing you might do about it, usually Undo. */
  action?: { label: string; run: () => void };
};

export type ToastInput = Omit<Toast, "id" | "tone"> & { tone?: Toast["tone"] };

export const TOAST_MS = 4000;
/** Longer when there is something to click, so Undo is reachable. */
export const TOAST_WITH_ACTION_MS = 9000;
/** Older toasts make room: a burst of saves must not bury the page. */
export const TOAST_LIMIT = 4;

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export function subscribeToasts(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getToasts = () => toasts;

export function dismissToast(id: number) {
  if (!toasts.some((toast) => toast.id === id)) return;
  toasts = toasts.filter((toast) => toast.id !== id);
  emit();
}

export function showToast(input: ToastInput): number {
  const id = nextId++;
  toasts = [...toasts, { ...input, tone: input.tone ?? "ok", id }].slice(-TOAST_LIMIT);
  emit();
  setTimeout(() => dismissToast(id), input.action ? TOAST_WITH_ACTION_MS : TOAST_MS);
  return id;
}

/**
 * "Moved to trash · Undo": the shape every reversible action reports in. If the undo itself fails
 * the visitor is told, rather than left believing the thing came back.
 */
export function showUndoToast(text: string, undo: () => Promise<void> | void, detail?: string): number {
  return showToast({
    text,
    detail,
    action: {
      label: "Undo",
      run: () => {
        Promise.resolve()
          .then(undo)
          .catch(() => showToast({ tone: "error", text: "Couldn't undo that", detail: "Reload the page to check where it stands." }));
      },
    },
  });
}
