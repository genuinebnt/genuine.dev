/** Rounds of "fix these" a model gets after its first answer. */
export const REPAIR_ROUNDS = 2;

/** What the server accepts as an instruction, less the words between its parts. */
export const INSTRUCTION_ROOM = 7_900;

/** What goes back to a model whose changes make no difference to what is there. */
export const CHANGES_NOTHING = 'what you propose is already so, and changes nothing. Propose what is not there yet, or leave "changes" empty and say in "answer" that nothing has to change';

export type Ask = (instruction: string, text: string) => Promise<string>;
/** An `Ask` that can show the model pictures, as base64 PNGs. Only a model that reads them is given any. */
export type SeeingAsk = (instruction: string, text: string, pictures?: string[]) => Promise<string>;

/** What a checker made of one answer: the result when there is one, and what is still wrong with it (empty when it is right). */
export type Attempt<T> = { value: T | null; problems: string[] };

export type Repaired<T> = { ok: true; value: T; tries: number; problems: string[] } | { ok: false; problems: string[]; tries: number };

/** The JSON object in a model's answer, which may be fenced or have a sentence around it. */
export function parseJsonObject(answer: string): unknown | null {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(answer);
  const candidates = [fenced?.[1], answer.slice(answer.indexOf("{"), answer.lastIndexOf("}") + 1), answer];
  for (const candidate of candidates) {
    if (!candidate?.trim()) continue;
    try {
      const value: unknown = JSON.parse(candidate);
      if (value && typeof value === "object" && !Array.isArray(value)) return value;
    } catch {
      // The next way of reading it.
    }
  }
  return null;
}

/**
 * Asks, checks the answer with something that is not a model, and sends what is wrong back until it is right or the rounds run out.
 * The best usable answer is kept (fewest problems). `abandoned` is checked before each correction so a closed card stops spending requests.
 */
export async function askUntilRight<T>(ask: Ask, first: string, again: (answer: string, problems: string[]) => string, source: string, check: (answer: string) => Attempt<T> | Promise<Attempt<T>>, abandoned: () => boolean = () => false): Promise<Repaired<T>> {
  let instruction = first;
  let best: { value: T; problems: string[] } | null = null;
  let problems: string[] = [];
  for (let tries = 1; tries <= REPAIR_ROUNDS + 1; tries++) {
    if (tries > 1 && abandoned()) return { ok: false, problems: ["the card was closed"], tries: tries - 1 };
    const answer = await ask(instruction, source);
    const attempt = await check(answer);
    problems = attempt.problems;
    if (attempt.value !== null) {
      if (!best || attempt.problems.length < best.problems.length) best = { value: attempt.value, problems: attempt.problems };
      if (attempt.problems.length === 0) return { ok: true, value: attempt.value, tries, problems: [] };
    }
    instruction = again(answer, problems);
  }
  return best ? { ok: true, value: best.value, tries: REPAIR_ROUNDS + 1, problems: best.problems } : { ok: false, problems, tries: REPAIR_ROUNDS + 1 };
}
