import { readdirSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { expect, it } from "vitest";

const app = join(import.meta.dirname, "../../app");

/** Pages no visit is kept of, because their address is a secret, and two that stand in for a page that is not there. */
const NOT_TIMED = [/^r\//, /^newsletter\//, /^gone$/, /^slow-down$/];

it("times every page a reader waits for the server to make", () => {
  const untimed = readdirSync(app, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith("page.tsx") && !file.startsWith("admin/"))
    .filter((file) => !NOT_TIMED.some((page) => page.test(dirname(file))))
    .filter((file) => /export default async/.test(readFileSync(join(app, file), "utf8")));
  expect(untimed).toEqual([]);
});
