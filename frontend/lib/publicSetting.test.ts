import { expect, it, vi } from "vitest";
import { publicSetting } from "./publicSetting";

const answer = vi.fn();
vi.mock("./speed/answers", () => ({ askApi: (path: string) => answer(path) }));

const setting = publicSetting<{ slugs: string[] }, string[]>("/api/featured", ["built in"], (sent) => sent.slugs);

it("draws a page with the built-in value when the setting cannot be read, and tells the owner's form", async () => {
  answer.mockResolvedValue({ ok: false, status: 500 });
  expect(await setting()).toEqual(["built in"]);
  await expect(setting.stored()).rejects.toThrow("/api/featured");
});

it("reads the stored value for both", async () => {
  answer.mockResolvedValue({ ok: true, json: async () => ({ slugs: ["a"] }) });
  expect(await setting()).toEqual(["a"]);
  expect(await setting.stored()).toEqual(["a"]);
});
