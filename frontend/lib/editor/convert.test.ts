import { describe, expect, it } from "vitest";
import { BLOCK_KINDS } from "./blockKinds";
import { CONVERSION_MATRIX, SHAPE_LABEL, conversionInstruction, convertShapeOnly, keepEverySentenceInstruction, keepSentence, meaningDelta, shapeOnlyTargets } from "./convert";

const LIST = "- Mutex: guards one value\n- RwLock: many readers or one writer\n- Atomic: lock-free for one word";

describe("convertShapeOnly", () => {
  it("turns a bulleted list into a stack, one name and role per line", () => {
    expect(convertShapeOnly(LIST, "stack")).toBe(":::stack\nMutex | guards one value\nRwLock | many readers or one writer\nAtomic | lock-free for one word\n:::");
  });

  it("turns a bulleted list into a matrix with a heading row", () => {
    expect(convertShapeOnly(LIST, "matrix")).toBe(":::matrix\n| Item | Notes |\n|---|---|\n| Mutex | guards one value |\n| RwLock | many readers or one writer |\n| Atomic | lock-free for one word |\n:::");
  });

  it("numbers a list and takes the numbers off again", () => {
    const numbered = convertShapeOnly(LIST, "numbers")!;
    expect(numbered.split("\n")[1]).toBe("2. RwLock: many readers or one writer");
    expect(convertShapeOnly(numbered, "bullets")).toBe(LIST);
  });

  it("refuses a stack when an item has no text to be the role", () => {
    expect(convertShapeOnly("- Mutex: guards one value\n- Atomic", "stack")).toBeNull();
  });

  it("refuses a pipe-delimited shape when a cell holds a pipe", () => {
    expect(convertShapeOnly("- a | b: c", "meta-pills")).toBeNull();
  });

  it("round-trips a grid through a matrix without changing a word", () => {
    const grid = ":::grid\n:::gitem Gateway\nRoutes requests.\n:::\n:::gitem Queue\nBuffers work.\n:::\n:::";
    const matrix = convertShapeOnly(grid, "matrix")!;
    expect(matrix).toContain("| Gateway | Routes requests. |");
    expect(convertShapeOnly(matrix, "grid")?.replace(/\n/g, " ")).toBe(grid.replace(/\n/g, " "));
  });

  it("keeps a timeline's year in the label when it becomes a list, and finds it again", () => {
    const timeline = ":::timeline\n2026 | Shipped | The reader.\n2025 | Started | The editor.\n:::";
    const list = convertShapeOnly(timeline, "bullets")!;
    expect(list).toBe("- 2026 Shipped: The reader.\n- 2025 Started: The editor.");
    expect(convertShapeOnly(list, "timeline")).toBe(timeline);
  });

  it("offers a timeline only when every item starts with a year", () => {
    expect(shapeOnlyTargets("- 2026 Shipped: it\n- Later: it")).not.toContain("timeline");
    expect(shapeOnlyTargets("- 2026 Shipped: it\n- 2025 Started: it")).toContain("timeline");
  });

  it("gives icon-cards a default icon and keeps the author's own when it round-trips", () => {
    const cards = convertShapeOnly(LIST, "icon-cards")!;
    expect(cards.split("\n")[1]).toBe("star | Mutex | guards one value");
    const own = ":::icon-cards\nshield | Safe | Nothing publishes alone.\n:::";
    expect(convertShapeOnly(convertShapeOnly(own, "stack")!, "icon-cards")).toBe(":::icon-cards\nstar | Safe | Nothing publishes alone.\n:::");
    expect(convertShapeOnly(own, "grid")).toContain(":::gitem Safe");
  });

  it("does not convert prose, which needs a model, or a block it cannot read", () => {
    expect(convertShapeOnly("Just a paragraph.", "bullets")).toBeNull();
    expect(convertShapeOnly(":::callout warn \"Heads up\"\nCareful.\n:::", "details")).toBeNull();
    expect(shapeOnlyTargets("Just a paragraph.")).toEqual([]);
  });

  it("does not convert a shape to itself", () => {
    expect(convertShapeOnly(LIST, "bullets")).toBeNull();
  });
});

describe("steps", () => {
  const RICH = "1. **Add an index**\n\n   Every worker reads the table without it.\n\n   ```sql\n   CREATE INDEX a\n     ON b (c);\n   ```\n\n2. **Try it**";
  const BLOCK = ':::steps\n:::step "Add an index"\nEvery worker reads the table without it.\n\n```sql\nCREATE INDEX a\n  ON b (c);\n```\n:::\n:::step "Try it"\n:::\n:::';

  it("take a numbered list with code in it, and give the same list back", () => {
    expect(convertShapeOnly(RICH, "steps")).toBe(BLOCK);
    expect(convertShapeOnly(BLOCK, "numbers")).toBe(RICH);
    expect(shapeOnlyTargets(BLOCK)).toEqual(["numbers"]);
  });

  it("take a plain list, its label as the title, and go on to any other shape", () => {
    const steps = convertShapeOnly(LIST, "steps")!;
    expect(steps).toContain(':::step "Mutex"\nguards one value\n:::');
    expect(convertShapeOnly(steps, "bullets")).toBe(LIST);
  });

  it("hold a block and code that shows one without ending early", () => {
    const inside = ':::steps\n:::step "Warn"\n:::callout tip "T"\nx\n:::\n\n```md\n:::\n```\n:::\n:::';
    expect(convertShapeOnly(inside, "numbers")).toBe('1. **Warn**\n\n   :::callout tip "T"\n   x\n   :::\n\n   ```md\n   :::\n   ```');
  });

  it("leave a list alone when its text is not under an item", () => {
    expect(convertShapeOnly("1. One\nloose words\n2. Two", "steps")).toBeNull();
  });
});

describe("code and its project", () => {
  const FENCE = "```rust\nfn main() {}\n```";
  const PROJECT = ':::codebase "main.rs"\n```rust filename="main.rs"\nfn main() {}\n```\n:::';

  it("names a code fence as a one-file project and takes the name off again", () => {
    expect(convertShapeOnly(FENCE, "codebase")).toBe(PROJECT);
    expect(convertShapeOnly(PROJECT, "code")).toBe(FENCE);
  });

  it("does not turn a fence of an unknown language into a project, since the file would have no name", () => {
    expect(convertShapeOnly("```brainfuck\n+++\n```", "codebase")).toBeNull();
  });

  it("leaves a project with a walkthrough or a second file alone", () => {
    const walkthrough = ':::codebase "x"\n```rust filename="main.rs"\nfn main() {}\n```\n:::step main.rs 1\nStart here.\n:::\n:::';
    expect(convertShapeOnly(walkthrough, "code")).toBeNull();
    expect(convertShapeOnly(':::codebase "x"\n```rust filename="a.rs"\n1\n```\n```rust filename="b.rs"\n2\n```\n:::', "code")).toBeNull();
  });

  it("keeps every line of the code when it changes shape", () => {
    expect(meaningDelta(FENCE, convertShapeOnly(FENCE, "codebase")!).dropped).toEqual([]);
  });
});

describe("CONVERSION_MATRIX", () => {
  it("takes every kind of block to every other, each with something to say about it", () => {
    const targets = BLOCK_KINDS.filter(({ target }) => target).map(({ id }) => id);
    for (const { id, directive } of BLOCK_KINDS) {
      const reached = CONVERSION_MATRIX[id].map(({ to }) => to).sort();
      // A sequence diagram is a Mermaid diagram as it is.
      expect(reached, id).toEqual(targets.filter((to) => to !== id && to !== directive).sort());
      expect(CONVERSION_MATRIX[id].filter(({ note, usual }) => !note && !usual), id).toEqual([]);
    }
  });

  it("is the catalogue's: every exact conversion it lists is one this module can write", () => {
    const sample = "- 2026 Shipped: the reader\n- 2025 Started: the editor";
    const unwritten: string[] = [];
    for (const [from, conversions] of Object.entries(CONVERSION_MATRIX)) {
      const exact = conversions.filter((conversion) => conversion.route === "shape");
      if (exact.length === 0) continue;
      const source = from === "bullets" ? sample : convertShapeOnly(sample, from) ?? (from === "code" ? "```rust\nx\n```" : null);
      if (!source) continue;
      for (const conversion of exact) if (convertShapeOnly(source, conversion.to) === null) unwritten.push(`${from} -> ${conversion.to}`);
    }
    expect(unwritten).toEqual([]);
  });

  it("marks every exact conversion as shape and every one that must choose wording as model", () => {
    expect(CONVERSION_MATRIX.prose.every((conversion) => conversion.route === "model")).toBe(true);
    expect(CONVERSION_MATRIX.stack.filter(({ usual }) => usual).every((conversion) => conversion.route === "shape")).toBe(true);
  });

  it("names what each shape-only conversion gives up", () => {
    const toMatrix = CONVERSION_MATRIX["icon-cards"].find((conversion) => conversion.to === "matrix");
    expect(toMatrix?.note).toBe("drops the icons; adds a heading row");
  });
});

describe("meaningDelta", () => {
  it("finds nothing dropped or added when a list becomes a stack", () => {
    expect(meaningDelta(LIST, convertShapeOnly(LIST, "stack")!)).toEqual({ dropped: [], added: [] });
  });

  it("names the heading row a matrix adds", () => {
    expect(meaningDelta(LIST, convertShapeOnly(LIST, "matrix")!).added).toEqual(["Item", "Notes"]);
  });

  it("lists a sentence that disappeared and one that was invented", () => {
    const delta = meaningDelta("The queue is bounded. It drops the oldest job.", "The queue is bounded. It never drops a job.");
    expect(delta).toEqual({ dropped: ["It drops the oldest job."], added: ["It never drops a job."] });
  });

  it("reads quoted directive titles and bare names as text, and colours and tones as settings", () => {
    const before = ":::callout warn \"Heads up\"\nMask the tag first.\n:::";
    const after = ":::callout tip \"Heads up\"\nMask the tag first.\n:::";
    expect(meaningDelta(before, after)).toEqual({ dropped: [], added: [] });
    expect(meaningDelta(":::gitem Queue\nBuffers.\n:::", "- Queue: Buffers.")).toEqual({ dropped: [], added: [] });
  });

  it("counts a repeated sentence, so deleting one copy is noticed", () => {
    expect(meaningDelta("Yes. Yes.", "Yes.").dropped).toEqual(["Yes."]);
  });
});

describe("meaningDelta edge cases", () => {
  it("ignores order, case, punctuation and markup", () => {
    expect(meaningDelta("**Use a mutex.** It is simple!", "- it is simple\n- use a MUTEX")).toEqual({ dropped: [], added: [] });
  });

  it("reads the code inside a fence as text, so a changed line is noticed, and ignores the fence markers", () => {
    expect(meaningDelta("```rust\nlet a = 1;\n```", "```ts\nlet a = 1;\n```")).toEqual({ dropped: [], added: [] });
    expect(meaningDelta("```rust\nlet a = 1;\n```", "```rust\nlet b = 2;\n```")).toEqual({ dropped: ["let a = 1;"], added: ["let b = 2;"] });
  });

  it("finds a dropped sentence when a paragraph becomes a callout that kept only the first", () => {
    const delta = meaningDelta("The queue is bounded. It was fixed in 5.10.", ':::callout note "Bounded"\nThe queue is bounded.\n:::');
    expect(delta.dropped).toEqual(["It was fixed in 5.10."]);
    expect(delta.added).toEqual(["Bounded"]);
  });

  it("finds a sentence the model invented", () => {
    expect(meaningDelta("Locks are slow.", "Locks are slow. They are also unsafe.").added).toEqual(["They are also unsafe."]);
  });

  it("finds nothing in an empty answer except everything dropped", () => {
    expect(meaningDelta("One. Two.", "").dropped).toEqual(["One.", "Two."]);
  });
});

describe("keepSentence", () => {
  it("puts a sentence back inside a callout, before its closing line", () => {
    expect(keepSentence(':::callout note "A"\nOne.\n:::', "Two.")).toBe(':::callout note "A"\nOne.\nTwo.\n:::');
  });

  it("puts it after a block whose body is not prose, so the structure is not broken", () => {
    expect(keepSentence(":::cards\n:::card blue \"A\" \"b\"\nx\n:::\n:::", "Two.")).toMatch(/:::\n\nTwo\.$/);
    expect(keepSentence("One.", "Two.")).toBe("One.\n\nTwo.");
  });

  it("makes the meaning check come out clean again", () => {
    const before = "One. Two.";
    const kept = keepSentence('Plain: One.', "Two.");
    expect(meaningDelta(before, kept).dropped).toEqual([]);
  });

  it("names every dropped sentence in the retry instruction", () => {
    expect(keepEverySentenceInstruction(["It was fixed in 5.10."])).toContain("“It was fixed in 5.10.”");
  });
});

describe("conversionInstruction", () => {
  it("names the block the text becomes and forbids adding to it", () => {
    const instruction = conversionInstruction("bullets", "cards");
    expect(instruction).toContain("Service cards");
    expect(instruction).toContain("Keep every fact");
    expect(instruction).toContain(SHAPE_LABEL.bullets.toLowerCase());
  });
});
