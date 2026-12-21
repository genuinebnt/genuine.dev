/**
* Optimistic actions with a soft undo (board 33, M358): like, save, approve, reorder and archive change the screen
* at once; if the server refuses, the item goes back where it was and says "Couldn't save. Try again". No spinner
* ever sits on the item while the request is out. React wiring is `hooks/useOptimisticAction.ts`; this file is the
* logic, so the rollback can be tested without a browser.
*/

/** The words an item shows beside its Try again button when the server refused. */
export const REFUSED_COPY = "Couldn’t save.";

export interface OptimisticSpec<Input, Result> {
  /** Which item the action is about; actions on the same item run one after another, so a rollback never races a newer change. */
  keyOf(input: Input): string;
  /** Shows the outcome now. Must be undone by `rollback`. */
  apply(input: Input): void;
  /** Asks the server; a rejection means it was refused. */
  send(input: Input): Promise<Result>;
  /** Puts the item back where it was before `apply`. */
  rollback(input: Input): void;
  /** Takes the server's own answer once it agrees (a like count that others moved meanwhile). */
  settle?(result: Result, input: Input): void;
  /** The server's reason for refusing, when it gave one worth showing. */
  reasonOf?(error: unknown): string | null;
}

/** An action the server turned down, kept so the item can offer Try again. */
export interface Refusal<Input> {
  input: Input;
  reason: string | null;
}

export type Refusals<Input> = ReadonlyMap<string, Refusal<Input>>;

export interface OptimisticRunner<Input> {
  /** Resolves true when the server accepted, false when it refused (the item is already back). */
  run(input: Input): Promise<boolean>;
  /** Applies the refused action again and re-sends it. */
  retry(key: string): Promise<boolean>;
  /** Forgets a refusal without retrying (the item stays as it was). */
  dismiss(key: string): void;
  refusals(): Refusals<Input>;
  /** Lets results reach `onChange` while a component is mounted; the returned function stops that (requests already out still finish). */
  attach(): () => void;
}

/**
* `getSpec` is read at every call so the callbacks may close over the latest render's state;
* `onChange` fires whenever the set of refusals changes.
*/
export function createOptimisticRunner<Input, Result>(
  getSpec: () => OptimisticSpec<Input, Result>,
  onChange: (refusals: Refusals<Input>) => void = () => {},
): OptimisticRunner<Input> {
  let refused: Map<string, Refusal<Input>> = new Map();
  const tails = new Map<string, Promise<unknown>>();
  let disposed = false;

  const publish = (next: Map<string, Refusal<Input>>) => {
    refused = next;
    if (!disposed) onChange(refused);
  };
  const without = (key: string) => {
    const next = new Map(refused);
    next.delete(key);
    return next;
  };

  async function attempt(input: Input): Promise<boolean> {
    const spec = getSpec();
    const key = spec.keyOf(input);
    if (refused.has(key)) publish(without(key));
    spec.apply(input);
    try {
      const result = await spec.send(input);
      spec.settle?.(result, input);
      return true;
    } catch (error) {
      spec.rollback(input);
      publish(new Map(refused).set(key, { input, reason: spec.reasonOf?.(error) ?? null }));
      return false;
    }
  }

  function enqueue(input: Input): Promise<boolean> {
    const key = getSpec().keyOf(input);
    const result = (tails.get(key) ?? Promise.resolve()).then(() => attempt(input));
    const tail = result.finally(() => {
      if (tails.get(key) === tail) tails.delete(key);
    });
    tails.set(key, tail);
    return result;
  }

  return {
    run: enqueue,
    retry: (key) => {
      const refusal = refused.get(key);
      return refusal ? enqueue(refusal.input) : Promise.resolve(false);
    },
    dismiss: (key) => {
      if (refused.has(key)) publish(without(key));
    },
    refusals: () => refused,
    attach: () => {
      disposed = false;
      return () => {
        disposed = true;
      };
    },
  };
}
