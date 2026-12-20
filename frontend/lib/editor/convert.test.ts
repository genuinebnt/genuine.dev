import { describe, expect, it } from "vitest";
import { CONVERSION_MATRIX, SHAPE_LABEL, conversionInstruction, convertShapeOnly, meaningDelta, shapeOf, shapeOnlyTargets } from "./convert";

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

describe("shapeOf", () => {
  it("names the shape of a list and of each directive it reads", () => {
    expect(shapeOf(LIST)).toBe("bullets");
    expect(shapeOf("1. a\n2. b")).toBe("numbers");
    expect(shapeOf(":::meta-pills\nLanguage | Rust\n:::")).toBe("meta-pills");
    expect(shapeOf(":::mermaid\ngraph TD\n:::")).toBeNull();
  });
});

describe("CONVERSION_MATRIX", () => {
  it("marks every exact conversion as shape and every one that must choose wording as model", () => {
    expect(CONVERSION_MATRIX.prose.every((conversion) => conversion.route === "model")).toBe(true);
    expect(CONVERSION_MATRIX.stack.every((conversion) => conversion.route === "shape")).toBe(true);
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

describe("conversionInstruction", () => {
  it("names the directive the text becomes and forbids adding to it", () => {
    const instruction = conversionInstruction("bullets", "cards");
    expect(instruction).toContain(":::cards");
    expect(instruction).toContain("Keep every fact");
    expect(instruction).toContain(SHAPE_LABEL.bullets.toLowerCase());
  });
});
