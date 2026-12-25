import { describe, expect, it } from "vitest";
import { answered, asked, decided, edited, ended, inPost, isReady, isWriting, lookAt, newTalk, readStored, soFar, type Version } from "./talk";

const version = (markdown: string): Version => ({ markdown, notes: [], lost: [] });
const askedTwice = () => {
  const first = answered(asked(newTalk("A."), { id: "1", asked: "Shorter" }), "1", "Two words went.", [version("B.")]);
  return answered(asked(first, { id: "2", asked: "Stronger" }), "2", "Now it is firm.", [version("C.")]);
};

describe("the talk about one item", () => {
  it("looks at the newest version, which waits until the author decides", () => {
    const talk = askedTwice();
    expect([talk.at, isReady(talk)]).toEqual([2, true]);
    expect(isReady(decided(talk, 2))).toBe(false);
  });

  it("is not ready while the next answer is being written", () => {
    const talk = asked(askedTwice(), { id: "3", asked: "Longer" });
    expect([isWriting(talk), isReady(talk)]).toEqual([true, false]);
    expect(isReady(ended(talk, "3", "stopped", "Stopped."))).toBe(true);
  });

  it("changes no version when the answer is only words", () => {
    const talk = answered(asked(newTalk("A."), { id: "1", asked: "Why?" }), "1", "Because.", []);
    expect([talk.at, talk.versions.length, isReady(talk)]).toEqual([0, 0, false]);
  });

  it("does not take a version with nothing left of it for the one in the post", () => {
    const talk = answered(asked(newTalk("A."), { id: "1", asked: "Clearer" }), "1", "", [{ ...version("A."), ticks: { base: "A.", name: "flow", changes: [], on: [], notSaid: [] } }]);
    expect([talk.at, inPost(talk, "A.")]).toEqual([1, 0]);
  });

  it("knows which version the post has", () => {
    const talk = askedTwice();
    expect([inPost(talk, "A."), inPost(talk, "B."), inPost(talk, "C."), inPost(talk, "D.")]).toEqual([0, 1, 2, null]);
  });

  it("takes what was typed into the post as the author's own version", () => {
    const kept = decided(askedTwice(), 2);
    expect(edited(kept, "C.", "C and more.")).toMatchObject({ yours: "C and more.", at: 0 });
    expect(edited(lookAt(askedTwice(), 1), "A.", "A, edited.")).toMatchObject({ yours: "A, edited.", at: 1 });
    expect(edited(kept, "C.", "A.")).toBe(kept);
  });

  it("tells the model what was said, newest last, within its room", () => {
    const told = soFar(askedTwice());
    expect(told.indexOf("Shorter")).toBeLessThan(told.indexOf("Stronger"));
    expect(told).toContain("version 2");
    expect(soFar(newTalk("A."))).toBe("");
    const long = Array.from({ length: 40 }, (_, n) => String(n)).reduce((talk, id) => answered(asked(talk, { id, asked: "x".repeat(300) }), id, "y".repeat(300), []), newTalk("A."));
    expect(soFar(long).length).toBeLessThan(2_000);
  });

  it("comes back as it was stored, with an unfinished answer marked as stopped", () => {
    const talk = asked(askedTwice(), { id: "3", asked: "Longer", about: "line 2" });
    const read = readStored(JSON.parse(JSON.stringify({ talk, here: "A.", index: 4, before: "", adds: false })));
    expect(read?.talk.versions).toEqual(talk.versions);
    expect(read?.talk.turns.at(-1)).toMatchObject({ about: "line 2", state: "stopped" });
    expect(readStored({ talk: { yours: 1 }, here: "" })).toBeNull();
  });
});
