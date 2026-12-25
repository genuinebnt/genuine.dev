import { describe, expect, it } from "vitest";
import { apart, blocksIn, fieldSays, followed, fromPicture, numbersOf, oneLine, placesOnly, quoted, recorded, together, withPicture, withPictures, type Drafted } from "./blockAsk";
import { ASKED_BLOCKS } from "./askedBlocks";
import { COMMANDS } from "./composer";
import { pointersIn } from "./pointAt";

const named = (words: string) => blocksIn(words).map(({ block }) => block.name);

describe("the blocks in a message", () => {
  it("finds a slash anywhere in a sentence, and not in a path or an unknown word", () => {
    expect(named("Show it as a /chart, then (/sequence) and /step-by-step.")).toEqual(["chart", "sequence", "step-by-step"]);
    expect(named("see src/chart and /chart/x, 3 /4, /charts, /plan")).toEqual([]);
  });

  it("reads the clause each one stands in", () => {
    const about = blocksIn("Show the p99 latency before and after as a /chart and how a retry goes as a /sequence in @queue-crash").map((one) => one.about);
    expect(about).toEqual(["the p99 latency before and after", "how a retry goes"]);
  });

  it("reads what comes after a block when nothing before it says what it is of", () => {
    const about = (words: string) => blocksIn(words).map((one) => one.about);
    expect(about("Add a /chart of the measured throughput and a /step-by-step of a crash in @queue-crash. Keep it small.")).toEqual(["the measured throughput", "a crash"]);
    expect(about("Show it as a /chart, then explain it")).toEqual(["it"]);
    expect(about("Turn the table into a /chart of all three")).toEqual(["the table"]);
  });

  it("has no block called like a command", () => {
    const commands = new Set(COMMANDS.map(({ name }) => name));
    expect(ASKED_BLOCKS.filter(({ name }) => commands.has(name))).toEqual([]);
  });
});

describe("the fields of a block", () => {
  const was: Drafted = { words: "a /chart b /flow c /chart", fields: [{ style: '"1"' }, { style: '"2"' }, { style: '"3"' }] };
  const styles = (now: string) => followed(was, now).map(({ style }) => style);

  it("stay with it while the words around it change", () => {
    expect(styles("again a /chart b /flow c /chart!")).toEqual(['"1"', '"2"', '"3"']);
  });

  it("go with it when it is taken out, and a new one starts empty", () => {
    expect(styles("a b /flow c /chart")).toEqual(['"2"', '"3"']);
    expect(styles("a /chart b c /chart")).toEqual(['"1"', '"3"']);
    expect(styles("a /chart /chart b /flow c /chart")).toEqual(['"1"', undefined, '"2"', '"3"']);
    expect(styles("a /table b /flow c /chart")).toEqual([undefined, '"2"', '"3"']);
  });

  it("a sketch goes to the block that has nothing yet, once, and leaves with its file", () => {
    const given = withPicture([{ data: '"1, 2"' }, {}], "queue.png", 1);
    expect(given[1].data).toBe(fromPicture("queue.png"));
    expect(withPicture([...given, {}], "queue.png", 2)[2].data).toBeUndefined();
    expect(withPicture(given, "other.png", 0)[0].data).toBe('"1, 2"');
    expect(withPictures(given, [])).toEqual([{ data: '"1, 2"' }, { data: undefined }]);
  });
});

describe("the lines under a message", () => {
  const drafted: Drafted = {
    words: "Latency as a /chart, a retry as a /sequence and the rest as a /table in @queue-crash",
    fields: [
      { data: quoted('Before 410; "After" 71 \\ night, style 96'), style: '"Lower is better"', where: "end of @queue-crash#numbers" },
      {},
      { data: fromPicture('my "sketch", where.png'), style: "like @queue-crash#latency", where: "at the cursor" },
    ],
  };

  it("say what was filled in and nothing about a block left alone", () => {
    expect(recorded(drafted).split("\n").slice(1)).toEqual([
      "",
      "Blocks asked for:",
      '1. /chart, data "Before 410; \\"After\\" 71 \\\\ night, style 96", style "Lower is better", where end of @queue-crash#numbers',
      '3. /table, data picture "my \\"sketch\\", where.png", style like @queue-crash#latency, where at the cursor',
    ]);
    expect(recorded({ words: "Just a /chart ", fields: [{}] })).toBe("Just a /chart ");
  });

  it("are taken apart again into the same words and fields", () => {
    expect(apart(recorded(drafted))).toEqual(drafted);
  });

  it("are words when they are not exactly that", () => {
    for (const said of ["Use a /chart\n\nBlocks asked for:\n1. /table, style \"Bold\"", "Use a /chart\n\nBlocks asked for:\none chart", "Use a /chart\n\nBlocks asked for:\n2. /chart, where at the cursor"]) {
      expect(apart(said).words).toBe(said);
    }
  });

  it("point at things as the words do, and tell a place from something to read", () => {
    expect(pointersIn(recorded(drafted)).map(({ ref }) => ref)).toEqual(["queue-crash", "queue-crash#numbers", "queue-crash#latency"]);
    expect([...placesOnly(drafted)]).toEqual(["queue-crash#numbers"]);
  });

  it("keep each field with its block when messages come back to the box together", () => {
    const back = together([drafted, { words: " ", fields: [] }, { words: "and a /flow", fields: [{ where: "at the cursor" }] }]);
    expect(blocksIn(back.words)).toHaveLength(4);
    expect(back.fields[3]).toEqual({ where: "at the cursor" });
  });
});

describe("what a card says", () => {
  const titleOf = (ref: string) => (ref.endsWith("#latency") ? "p99 by worker count" : "The numbers");

  it("names what was chosen, and who chooses otherwise", () => {
    expect(fieldSays("data", undefined, titleOf)).toEqual({ text: "your words", chosen: false });
    expect(fieldSays("style", undefined, titleOf).text).toBe("assistant picks");
    expect(fieldSays("data", "@q#latency", titleOf).text).toBe("p99 by worker count");
    expect(fieldSays("style", "like @q#latency", titleOf).text).toBe("like “p99 by worker count”");
    expect(fieldSays("where", "end of @q#numbers", titleOf).text).toBe("end of “The numbers”");
    expect(fieldSays("data", quoted("mail me @home"), titleOf).text).toBe("mail me @home");
  });

  it("draws typed numbers, and only when there are some to compare", () => {
    expect(numbersOf(quoted("p99: 410, 71.5; 96ms"))).toEqual([410, 71.5, 96]);
    expect(numbersOf(quoted("p99 is 410"))).toBeNull();
    expect(numbersOf("@post#v2-1-2")).toBeNull();
  });

  it("keeps pasted rows apart on one line", () => {
    expect(oneLine("Before\t410\r\nAfter\t71\n")).toBe("Before 410; After 71");
  });
});
