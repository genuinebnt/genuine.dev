/**
 * Lets the screen show where one of the assistant's browser actions lands before it runs. The presence layer registers itself
 * while the editor is open; without it an action just runs.
 */
export type Stage = <Result>(action: string, args: unknown, perform: () => Result, stopped: Result) => Promise<Result>;

let registered: Stage | null = null;

export function registerStage(stage: Stage): () => void {
  registered = stage;
  return () => {
    if (registered === stage) registered = null;
  };
}

/** Runs `perform` through the stage; `stopped` is the answer when the owner stops the run before it ran. */
export function onStage<Result>(action: string, args: unknown, perform: () => Result, stopped: Result): Promise<Result> {
  return registered ? registered(action, args, perform, stopped) : Promise.resolve(perform());
}
