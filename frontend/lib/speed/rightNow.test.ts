import { expect, it } from "vitest";
import { slowHalf } from "./rightNow";

const reading = (network: number, server: number, database = 1) => ({ network, server, database });

it("blames the server only for its own work, however far it is", () => {
  expect(slowHalf({ now: reading(150, 300), usual: reading(150, 5) })).toBe("server");
  expect(slowHalf({ now: reading(320, 5), usual: reading(300, 5) })).toBeNull();
});

it("calls the network slow against what is usual from here", () => {
  expect(slowHalf({ now: reading(320, 5), usual: reading(150, 5) })).toBe("network");
  expect(slowHalf({ now: reading(320, 5), usual: null })).toBeNull();
  expect(slowHalf({ now: reading(450, 5), usual: null })).toBe("network");
});

it("says nothing of a server that did not answer", () => {
  expect(slowHalf({ now: null, usual: reading(150, 5) })).toBeNull();
});
