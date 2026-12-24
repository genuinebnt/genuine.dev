import { describe, expect, it } from "vitest";
import { goneTools, picksOf, serverLine, startingUses, type Offer, type ServerTool, type ToolServer } from "./servers";

const offer: Offer = {
  server: "Papers",
  tools: [
    { name: "find", description: "Finds papers.", reads_only: true, seen: "a1", unusable: null },
    { name: "file", description: "Files a paper.", reads_only: false, seen: "b2", unusable: null },
    { name: "odd", description: "", reads_only: false, seen: "c3", unusable: "The server does not say what it does." },
  ],
};
const kept = (name: string, asks: boolean): ServerTool => ({ name, asks, called: `papers.${name}`, description: "" });
const server: ToolServer = { id: "1", name: "papers", title: "Papers", url: "https://papers.example.org/mcp", note: "", token_hint: null, suggested: false, tools: [], state: "ready", detail: [] };

describe("choosing a server's tools", () => {
  it("starts every tool off, a saved one as it was, and one that cannot be used always off", () => {
    expect(startingUses(offer, [])).toEqual({ find: "off", file: "off", odd: "off" });
    expect(startingUses(offer, [kept("find", false), kept("file", true), kept("odd", false)])).toEqual({ find: "use", file: "ask", odd: "off" });
  });

  it("sends back what was read of each chosen tool", () => {
    expect(picksOf(offer, { find: "use", file: "ask", odd: "use" })).toEqual([
      { name: "find", seen: "a1", asks: false },
      { name: "file", seen: "b2", asks: true },
    ]);
  });

  it("names the chosen tools the server dropped", () => {
    expect(goneTools(offer, [kept("find", false), kept("cite", false)])).toEqual(["cite"]);
  });
});

it("says how many tools a server gives and how many ask", () => {
  expect(serverLine({ ...server, tools: [kept("find", false), kept("file", true)] })).toBe("2 tools, 1 asks you first · papers.example.org");
  expect(serverLine({ ...server, tools: [kept("file", true)] })).toBe("1 tool, asks you first · papers.example.org");
  expect(serverLine({ ...server, suggested: true })).toBe("papers.example.org");
});
