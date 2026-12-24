import { describe, expect, it } from "vitest";
import { paletteCommands } from "../search/commands";
import { appCommands, chatCommands } from "./appCommands";

const run = () => {};
const palette = () =>
  paletteCommands({ signedIn: true, pathname: "/admin", topics: [], run, navigate: run, agent: { actions: [], ask: run, open: run }, actions: [{ of: "chat", id: "pause", label: "Pause this conversation", run }] });

describe("the app's commands in the chat", () => {
  it("are typed as one word each: a page by its name, a setting by its section", () => {
    const names = appCommands(palette()).map(({ name }) => name);
    expect(names).toEqual(expect.arrayContaining(["calendar", "settings-topics", "new-post", "toggle-theme"]));
    expect(names.filter((name) => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name))).toEqual([]);
  });

  it("leave out the chat's own actions, which have short names, and opening the chat", () => {
    const names = appCommands(palette()).map(({ name }) => name);
    expect(names).not.toContain("pause-this-conversation");
    expect(names).not.toContain("open-the-assistant");
    expect(chatCommands([{ of: "chat", id: "pause", label: "Pause this conversation", run }]).map(({ name }) => name)).toEqual(["pause"]);
  });
});
