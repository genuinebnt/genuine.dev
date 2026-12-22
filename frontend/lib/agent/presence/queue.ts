/**
 * The assistant's actions on screen, one after another, so each can be seen (docs/AGENT-ARCHITECTURE.md §11): the ring lands
 * first, the action follows, then it dwells. A long queue runs as one group, so watching never makes the work slower. All
 * waits are clock time.
 */

/** How long the ring shows before the action it points at. */
export const LEAD_MS = 300;
/** How long an action stays ringed, by what it did. */
export const DWELL_MS = { panel: 200, block: 400, move: 500 } as const;
/** More waiting actions than this are shown as one group. */
export const BATCH_OVER = 6;

export type Step = {
  kind: keyof typeof DWELL_MS;
  /** Rings the target (and moves the pointer to it). Returns what takes the ring off. */
  show: (grouped: boolean) => () => void;
  run: () => unknown;
  /** Called instead of `run` when the owner stops before this step began. */
  dropped?: () => void;
};

const wait = (ms: number) => new Promise<void>((resolve) => (ms > 0 ? setTimeout(resolve, ms) : resolve()));

export class PresenceQueue {
  private steps: Step[] = [];
  private running = false;
  private held: (() => void) | null = null;
  private paused = false;

  constructor(
    private readonly fast: () => boolean = () => false,
    /** Told when a group starts and ends, so the banner can say how many it is applying. */
    private readonly onGroup: (size: number) => void = () => undefined,
    /** Told while there is still something to show, so the banner does not say Done over an edit that is still landing. */
    private readonly onBusy: (busy: boolean) => void = () => undefined,
  ) {}

  /** How many actions have not started. */
  get waiting(): number {
    return this.steps.length;
  }

  add(step: Step) {
    this.steps.push(step);
    void this.drain();
  }

  pause() {
    this.paused = true;
  }

  resume() {
    this.paused = false;
    this.held?.();
    this.held = null;
  }

  /** Forgets what has not started; what already runs finishes. */
  clear() {
    for (const step of this.steps.splice(0)) step.dropped?.();
    this.resume();
  }

  private async drain() {
    if (this.running) return;
    this.running = true;
    this.onBusy(true);
    try {
      // The caller's turn first: actions asked for together are counted together.
      await Promise.resolve();
      while (this.steps.length > 0) {
        if (this.paused) await new Promise<void>((resolve) => (this.held = resolve));
        if (this.steps.length === 0) break;
        const group = this.steps.length > BATCH_OVER ? this.steps.splice(0) : this.steps.splice(0, 1);
        const grouped = group.length > 1;
        if (grouped) this.onGroup(group.length);
        const clear = group.map((step) => step.show(grouped));
        try {
          await wait(this.fast() ? 0 : LEAD_MS);
          for (const step of group) await step.run();
          await wait(this.fast() ? 0 : Math.max(...group.map((step) => DWELL_MS[step.kind])));
        } catch {
          // A step that fails has said so itself; the queue goes on.
        } finally {
          clear.forEach((off) => off());
          if (grouped) this.onGroup(0);
        }
      }
    } finally {
      this.running = false;
      this.onBusy(false);
    }
  }
}
