import { describe, expect, it } from "vitest";
import { iconOf } from "../../components/search/icons";
import { AUTHOR_PAGES, paletteCommands } from "./commands";

const commands = paletteCommands({ signedIn: true, pathname: "/writing/x", topics: ["rust"], run: () => undefined, navigate: () => undefined, agent: { actions: [], ask: () => undefined, open: () => undefined }, schedule: () => undefined });
const iconFor = (id: string) => {
  const command = commands.find((one) => one.id === id);
  return command && iconOf({ type: "command", command });
};

describe("the icons of ⌘K's commands", () => {
  it("tell the places to go apart", () => {
    const places = ["go-home", "go-writing", "go-series", "go-wiki", "go-graph", "go-discover", "go-topics"].map(iconFor);
    expect(new Set(places).size).toBe(places.length);
  });

  it("give every page of the author one of its own, not the pen of the section", () => {
    expect(AUTHOR_PAGES.filter(([, href]) => iconFor(`go-${href}`) === "pen").map(([label]) => label)).toEqual([]);
  });
});
