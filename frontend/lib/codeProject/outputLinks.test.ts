import { describe, expect, it } from "vitest";
import { splitOutputLinks } from "./outputLinks";

const files = new Set(["src/queue.rs", "src/main.rs", "limiter/bucket.py", "bucket.py"]);

describe("splitOutputLinks", () => {
  it("links a compiler location and keeps the text around it", () => {
    expect(splitOutputLinks("  --> src/queue.rs:29:21\n", files)).toEqual([
      "  --> ",
      { text: "src/queue.rs:29:21", file: "src/queue.rs", line: 29 },
      "\n",
    ]);
  });

  it("links a Python traceback line by the file's full path under the runner's folder", () => {
    const [, link] = splitOutputLinks('File "/tmp/run/limiter/bucket.py", line 12, in try_take', files);
    expect(link).toEqual({ text: 'limiter/bucket.py", line 12', file: "limiter/bucket.py", line: 12 });
  });

  it("prefers the longest file path the output path ends with", () => {
    const [link] = splitOutputLinks("limiter/bucket.py:3", files);
    expect(link).toMatchObject({ file: "limiter/bucket.py" });
  });

  it("leaves locations in files the project does not have as plain text", () => {
    expect(splitOutputLinks("/rustc/abc/library/core/src/option.rs:2000:5", files)).toEqual(["/rustc/abc/library/core/src/option.rs:2000:5"]);
  });

  it("returns plain output untouched", () => {
    expect(splitOutputLinks("kept 4 of 10", files)).toEqual(["kept 4 of 10"]);
    expect(splitOutputLinks("", files)).toEqual([]);
  });
});
