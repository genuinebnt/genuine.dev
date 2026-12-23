/** Openings of a question that asks for a change rather than an answer: "Can you make this shorter?" */
const POLITE_REQUEST = /^(please\b|(can|could|would|will) (you|we)\b(?! (explain|tell)\b)|(can|could) (this|it|these) be\b|(why|how|what) (don't|not|about)\b|should we\b)/i;

/** Whether what was typed about some text wants an answer, which must never take the text's place. */
export function asksQuestion(typed: string): boolean {
  const asked = typed.trim();
  if (POLITE_REQUEST.test(asked)) return false;
  // "Is this accurate? Answer briefly." is a question too, so the mark counts at the end of any sentence.
  return /\?(\s|$)/.test(asked) || /^(explain|tell me|why|what|how|is|are|does|do|who|when|where|which)\b/i.test(asked);
}
