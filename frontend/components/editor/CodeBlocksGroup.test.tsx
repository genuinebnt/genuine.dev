import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CodeOutcome } from "../../lib/editor/codeResults";
import { CodeBlocksGroup } from "./CodeBlocksGroup";
import type { CodeBlocks } from "./useCodeBlocks";
import type { EditorSession } from "./useEditorSession";

const run = { stdout: "3\n", stderr: "", exit_code: 0, timed_out: false, output_truncated: false, duration_ms: 310 };
const outcome = (over: Partial<CodeOutcome>): CodeOutcome => ({ block: 0, language: "rust", expected: null, status: "passed", reason: null, runs: [run, run], mismatch: null, message: null, ...over });
const target = (index: number, label: string) => ({ index, pos: index * 10, language: "rust", code: `code${index}`, project: false, label });

function render(over: Partial<CodeBlocks>): string {
  const codeBlocks = {
    status: { available: true, reason: null },
    targets: [],
    hasCode: true,
    results: {},
    testing: false,
    testAll: async () => {},
    stopTesting: () => {},
    fix: null,
    startFix: async () => {},
    stopFix: () => {},
    acceptFix: () => {},
    closeFix: () => {},
    ...over,
  } as CodeBlocks;
  return renderToStaticMarkup(<CodeBlocksGroup session={{ codeBlocks, editor: {}, aiModel: "gemini" } as unknown as EditorSession} />);
}

describe("the Code blocks group in Checks", () => {
  it("is absent when the draft has no code at all", () => {
    expect(render({ hasCode: false })).toBe("");
  });

  it("says what to do when no block is marked runnable", () => {
    expect(render({ targets: [] })).toContain("Mark one in the Block tab");
  });

  it("stays off with the site's reason when there is no sandbox", () => {
    const html = render({ targets: [target(0, "Rust · ring buffer")], status: { available: false, reason: "Running code isn’t set up on this site." } });
    expect(html).toContain("Running code isn’t set up on this site.");
    expect(html).toMatch(/<button[^>]*disabled[^>]*>▶ Test all blocks/);
  });

  it("lists each block with what testing found: a pass, a failure with Fix, a flaky one with Show both", () => {
    const html = render({
      targets: [target(0, "Rust · ring buffer"), target(1, "Rust · MPMC queue"), target(2, "Python · timing"), target(3, "Shell · install")],
      results: {
        0: { phase: "done", code: "code0", outcome: outcome({ expected: "3" }) },
        1: { phase: "done", code: "code1", outcome: outcome({ status: "failed", reason: "exit", runs: [{ ...run, exit_code: 101, stderr: "panicked at src/main.rs:9:5" }] }) },
        2: { phase: "done", code: "code2", outcome: outcome({ status: "flaky" }) },
        3: { phase: "queued", code: "code3", outcome: null },
      },
    });
    expect(html).toContain("passes · 0.31 s · output matches");
    expect(html).toContain("panics at line 9 · exit 101");
    expect(html).toContain("differs between two runs · flaky");
    expect(html).toContain("waiting for a free sandbox slot");
    expect(html.match(/>Fix</g)).toHaveLength(1);
    expect(html).toContain("Show both");
  });
});
