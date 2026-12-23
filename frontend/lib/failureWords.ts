import { isNetworkError } from "./connection";

/** The errors a browser or a slip in our own code raises. Their messages speak to a programmer ("Cannot read properties of null"). */
const NOT_FOR_READERS = [TypeError, ReferenceError, RangeError, SyntaxError];

/**
 * What to say on screen for something that was caught. An error this app or its server raised carries a sentence written for
 * the person reading it; a request that never arrived and a fault in the code do not, so those get plain words of their own.
 * `otherwise` is what the screen says when the error has nothing fit to show.
 */
export function failureWords<Otherwise>(error: unknown, otherwise: Otherwise): string | Otherwise {
  if (isNetworkError(error)) return "The server could not be reached. Check your connection and try again.";
  if (!(error instanceof Error) || NOT_FOR_READERS.some((kind) => error instanceof kind)) return otherwise;
  // An aborted request or a full browser store, and a crash inside the renderer: `Error`s too, by classes of the platform.
  if (error instanceof DOMException || error instanceof WebAssembly.RuntimeError) return otherwise;
  return error.message || otherwise;
}
