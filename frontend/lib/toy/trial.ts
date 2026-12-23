import { lookOf } from "./inside";
import { withEndingLoops } from "./loops";
import { openSealed, type Said } from "./frame";

/** What a toy may weigh, the same as the renderer allows (`toy.rs`). */
export const MOST_BYTES = 60 * 1024;

/** The width of the narrowest phone a post is read on. */
const NARROWEST = 320;

/** A toy that has not said it is done by then hangs. */
const PATIENCE_MS = 8_000;

/** One thing looked at, in the words of the card; `why` says what is wrong and is there only when it did not pass. */
export type Look = { said: string; why?: string };

export type Tried = { looks: Look[]; /** The first thing that is wrong, for the one who has to fix it. */ problem: string | null; /** It could not be tried here, so nothing was learned about it. */ untried?: boolean };

type Found = { open: boolean; errors: string[]; asked: string[]; tried?: Extract<Said, { toy: "tried" }> };

const weightOf = (source: string) => new TextEncoder().encode(source).length;

/** `null` where the toy never came as far as that check. */
export function verdict(source: string, { open, errors, asked, tried }: Found): Tried {
  const bytes = weightOf(source);
  const unfinished = "It stopped answering before this could be looked at.";
  const looks: Look[] = [
    { said: "Opens without an error", why: errors[0] ? `It failed: ${errors[0]}` : !open || !tried ? "It never finished opening." : undefined },
    { said: `Fits a ${NARROWEST} px phone`, why: !tried ? unfinished : tried.wide ? `It is ${tried.wide.by} px too wide${tried.wide.what ? ` at ${tried.wide.what}` : ""}.` : undefined },
    { said: "Works with the keyboard", why: !tried ? unfinished : tried.reach ? `${tried.reach}.` : undefined },
    { said: "Still when animation is off", why: !tried ? unfinished : tried.moves ? "It moves by itself although animation is off." : undefined },
    { said: "Asks the internet for nothing", why: asked[0] ? `It asked for ${asked[0]}, which it does not get.` : undefined },
    { said: `${Math.max(1, Math.round(bytes / 1024))} KB of the ${MOST_BYTES / 1024} KB allowed`, why: bytes > MOST_BYTES ? "It is too large." : undefined },
  ];
  const wrong = looks.find((look) => look.why);
  return { looks, problem: wrong ? `${wrong.said}: no. ${wrong.why}` : null };
}

/** Each toy is tried once, however many cards show it. */
const known = new Map<string, Promise<Tried>>();

/** Opens the toy out of sight, as narrow as a small phone and with animation off, uses it, and says what was found. */
export function tryToy(source: string): Promise<Tried> {
  const before = known.get(source);
  if (before) return before;
  const tried = run(source).catch((): Tried => {
    // The code that tries it did not load, as after an update of the site.
    known.delete(source);
    return { looks: [], problem: "It could not be tried. Reload the page to try it.", untried: true };
  });
  known.set(source, tried);
  return tried;
}

async function run(source: string): Promise<Tried> {
  const guarded = await withEndingLoops(source);
  return new Promise((resolve) => {
    const found: Found = { open: false, errors: [], asked: [] };
    const frame = document.createElement("iframe");
    frame.className = "toy-trial";
    frame.setAttribute("aria-hidden", "true");
    frame.tabIndex = -1;
    frame.width = String(NARROWEST);
    frame.height = "640";
    const done = () => {
      clearTimeout(limit);
      stop();
      frame.remove();
      resolve(verdict(source, found));
    };
    const stop = openSealed(frame, guarded, { look: lookOf(document.documentElement), still: true, trial: true }, (said) => {
      if (said.toy === "open") found.open = true;
      else if (said.toy === "error") found.errors.push(String(said.message).slice(0, 300));
      else if (said.toy === "asked") found.asked.push(String(said.address).slice(0, 200));
      else if (said.toy === "tried") {
        found.tried = said;
        done();
      }
    });
    const limit = setTimeout(done, PATIENCE_MS);
    document.body.append(frame);
  });
}
