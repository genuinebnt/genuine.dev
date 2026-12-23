import { describe, expect, it } from "vitest";
import registry from "./directives.generated.json";
import { cleanSetting, readSettings, settingsOf, writeSetting } from "./blockSettings";

const CHART = ':::chart "p99 latency" ms lower\nqueue | 8 threads\nMutex | 104\n:::';
const setting = (directive: string, name: string) => settingsOf(directive).find((found) => found.name === name)!;

describe("a block's settings", () => {
  it("reads and rewrites every example in the registry without changing it", () => {
    for (const { name, args, example } of registry.directives.filter((entry) => entry.args.length > 0)) {
      const values = readSettings(name, example);
      for (const arg of args.filter((found) => found.required)) expect(values, `${name} ${arg.name}`).toHaveProperty(arg.name);
      for (const [key, value] of Object.entries(values)) expect(writeSetting(name, example, key, value), `${name} ${key}`).toBe(example);
    }
  });

  it("knows which way is better from a unit, wherever they stand", () => {
    expect(readSettings("chart", CHART)).toEqual({ title: "p99 latency", unit: "ms", better: "lower" });
    expect(readSettings("chart", ':::chart "Throughput" higher\n:::')).toEqual({ title: "Throughput", better: "higher" });
  });

  it("changes one setting and leaves the rest of the block as written", () => {
    expect(writeSetting("chart", CHART, "better", "higher")).toBe(CHART.replace("lower", "higher"));
    expect(writeSetting("chart", CHART, "unit", null)).toBe(CHART.replace(" ms", ""));
    expect(writeSetting("chart", CHART, "title", "")).toBe(CHART.replace("p99 latency", ""));
  });

  it("keeps the place of an empty subtitle, which the colour after it is read by", () => {
    expect(writeSetting("accordion", ':::accordion 1 "Phase one"\n:::', "colour", "teal")).toBe(':::accordion 1 "Phase one" "" teal\n:::');
  });

  it("keeps words no setting accounts for", () => {
    expect(writeSetting("chart", ':::chart "Speed" ms lower extra\n:::', "better", null)).toBe(':::chart "Speed" ms extra\n:::');
  });

  it("keeps the space typed before the next word of a label", () => {
    const typed = writeSetting("section", ":::section system\n:::", "label", "system ");
    expect(readSettings("section", typed).label).toBe("system ");
  });

  it("writes only what the opening line can hold", () => {
    expect(cleanSetting(setting("chart", "title"), 'the "fast" one')).toBe("the 'fast' one");
    expect(cleanSetting(setting("chart", "unit"), "req / s")).toBe("req/s");
    expect(cleanSetting(setting("chart", "unit"), "")).toBe("");
    expect(cleanSetting(setting("accordion", "phase"), "two")).toBeNull();
    expect(cleanSetting(setting("accordion", "phase"), "")).toBeNull();
  });

  it("leaves out the run a trace shows, which is not typed", () => {
    expect(settingsOf("trace").map(({ name }) => name)).toEqual(["caption"]);
    expect(writeSetting("trace", ':::trace abc "Was"\n:::', "caption", "Now")).toBe(':::trace abc "Now"\n:::');
  });

  it("offers the two ways through a drawing once it has steps to go through", () => {
    const names = (source: string) => settingsOf("flow", source).map(({ name }) => name);
    const steps = ':::flow "A job"\napi: API\n@step api: It starts.\n:::';
    expect(names(':::flow "A job"\napi: API\n:::')).toEqual(["caption"]);
    expect(names(steps)).toEqual(["caption", "follow"]);
    const following = writeSetting("flow", steps, "follow", true);
    expect(following.split("\n")[0]).toBe(':::flow "A job" follow');
    expect(writeSetting("flow", following, "follow", null)).toBe(steps);
  });
});
