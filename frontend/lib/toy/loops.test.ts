import { describe, expect, it } from "vitest";
import { withEndingLoops } from "./loops";

/** Runs the guarded script with a `$turn` that gives a loop `turns` turns, and gives what it threw. */
async function run(script: string, turns: number) {
  const guarded = (await withEndingLoops(`<p>while (1)</p><script>${script}</script>`)).match(/<script>([\s\S]*)<\/script>/)![1];
  let left = turns;
  const turn = () => {
    if (left-- === 0) throw new Error("no end");
    return true;
  };
  return new Function("$turn", `${guarded}; return typeof out === "undefined" ? undefined : out;`)(turn);
}

describe("a loop in a toy", () => {
  it.each(["while (true) {}", "while (true);", "do {} while (1, true)", "for (;;) {}", "for (let i = 0; ; i++);", "const f = () => { for (let i = 0; i < 1; ) { while (true) {} } }; f()"])("is stopped when it has no end: %s", async (script) => {
    await expect(run(script, 50)).rejects.toThrow("no end");
  });

  it("does what it did when it has one", async () => {
    await expect(run('let out = ""; for (let i = 0, n = 3; i < n; i++) out += i; let k = 2; while (k--) out += "while (true)"[0]; do { out += "x" } while (out.length < 7);', 50)).resolves.toBe("012wwxx");
  });

  it("is stopped in the handler of a button too, whose text stays what it was", async () => {
    await expect(withEndingLoops(`<button title="for you" onclick='while (n &lt; 5) n = "a"'>while</button>`)).resolves.toBe('<button title="for you" onclick="while ($turn() &amp;&amp; (n &lt; 5)) n = &quot;a&quot;">while</button>');
  });

  it("is left alone in a script nobody can read, which the browser then reports", async () => {
    const broken = "<script>while (true {</script>";
    await expect(withEndingLoops(broken)).resolves.toBe(broken);
  });
});
