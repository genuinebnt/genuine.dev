/** Looks at an answer before it is shown and returns what is wrong with it, in words; none means nothing to say. */
export type Verify = (answer: string) => string[];
export type KeptTo = (original: string, answer: string) => string | null;

/** One thing to do with an item. */
export type Task = {
  /** What the author's line says. */
  asked: string;
  /** What the model is told, when that is more than the author's line. */
  instruction?: string;
  /** The kind of block it becomes, and whether nothing else was asked, so that an exact conversion does it. */
  to?: string;
  bare?: boolean;
  /** The language code is converted to. */
  language?: string;
  /** Three versions in one answer. */
  three?: boolean;
  /** Writes the boxes and arrows of a drawn picture down, so that each can be tapped. */
  recipe?: boolean;
  /** Whether every sentence is to stay; one that does not is named and can be put back. */
  keepsWords?: boolean;
  /** Any extra look at the answer, in words for the author. */
  verify?: Verify;
  /** Sends an answer that did more than was asked back to the model. */
  keptTo?: KeptTo;
  /** What the answer is counted as among the kept and discarded ones. */
  countedAs?: string;
};
