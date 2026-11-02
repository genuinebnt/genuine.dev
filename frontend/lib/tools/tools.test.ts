import { describe, expect, it } from "vitest";
import { evaluateExpression } from "./expression";
import { hashResult, parseHashRequest, runTools, type ToolEnv } from "./index";

// Monday 2 November 2026, 10:00 in London (UTC+0 that day).
const env: ToolEnv = { now: new Date("2026-11-02T10:00:00Z"), timeZone: "Europe/London", uuid: () => "00000000-0000-4000-8000-000000000000" };

const first = (text: string) => runTools(text, env)?.results[0];
const title = (text: string) => first(text)?.title;
const copy = (text: string) => first(text)?.copy;

describe("calculator", () => {
  it("respects precedence and right-associative powers", () => {
    expect(evaluateExpression("2 + 3 * 4")).toBe(14);
    expect(evaluateExpression("2 ^ 3 ^ 2")).toBe(512);
    expect(evaluateExpression("-2^2")).toBe(-4);
  });

  it("reads percentages the way people say them", () => {
    expect(evaluateExpression("20% of 150")).toBe(30);
    expect(evaluateExpression("80 + 15%")).toBeCloseTo(92);
    expect(evaluateExpression("200 - 10%")).toBeCloseTo(180);
  });

  it("treats % between two operands as a remainder", () => {
    expect(evaluateExpression("10 % 3")).toBe(1);
    expect(evaluateExpression("10 mod 4")).toBe(2);
  });

  it("evaluates functions, constants, factorials and bit operations", () => {
    expect(evaluateExpression("sqrt(16) + max(1, 7, 3)")).toBe(11);
    expect(evaluateExpression("5!")).toBe(120);
    expect(evaluateExpression("0xff & 0b1010")).toBe(10);
    expect(evaluateExpression("1 << 10")).toBe(1024);
    expect(evaluateExpression("2 * pi")).toBeCloseTo(6.2832, 4);
  });

  it("refuses text that is not maths instead of guessing", () => {
    expect(evaluateExpression("hello")).toBeNull();
    expect(evaluateExpression("2026")).toBeNull();
    expect(evaluateExpression("1 / 0")).toBeNull();
    expect(evaluateExpression("process.exit(1)")).toBeNull();
    expect(evaluateExpression("constructor")).toBeNull();
    expect(evaluateExpression("2 +")).toBeNull();
  });

  it("answers with grouped digits and copies the plain number", () => {
    expect(title("1200 * 1000")).toBe("1,200,000");
    expect(copy("1200 * 1000")).toBe("1200000");
    expect(copy("0.1 + 0.2")).toBe("0.3");
  });
});

describe("unit conversion", () => {
  it("converts across systems", () => {
    expect(copy("5 km to mi")).toBe("3.10685596119 mi");
    expect(copy("1.5 gb to mb")).toBe("1500 MB");
    expect(copy("1 gib in mib")).toBe("1024 MiB");
  });

  it("converts temperature through its offsets", () => {
    expect(copy("100 f to c")).toBe("37.7777777778 °C");
    expect(copy("0 c in k")).toBe("273.15 K");
  });

  it("refuses a conversion between different kinds of unit", () => {
    expect(runTools("5 km to kg", env)).toBeNull();
  });

  it("lists the usual alternatives for a bare quantity", () => {
    const answer = runTools("2 hours", env)!;
    expect(answer.results.map((r) => r.copy)).toContain("120 min");
  });
});

describe("dates", () => {
  it("adds calendar units to now", () => {
    expect(copy("in 3 weeks")).toBe("2026-11-23");
    expect(copy("10 days ago")).toBe("2026-10-23");
    expect(copy("in 2 hours")).toBe("2026-11-02 12:00");
  });

  it("clamps month arithmetic to the end of a shorter month", () => {
    expect(copy("2026-01-31 + 1 month")).toBe("2026-02-28");
  });

  it("counts days until a named day, rolling to next year when it has passed", () => {
    expect(title("days until christmas")).toBe("53 days");
    expect(title("days until halloween")).toBe("363 days");
  });

  it("counts between two dates with a calendar breakdown", () => {
    const result = first("days between 2026-01-01 and 2026-03-15")!;
    expect(result.title).toBe("73 days");
    expect(result.facts).toContainEqual(["Calendar", "2 months, 14 days"]);
  });

  it("names the weekday and the ISO week", () => {
    expect(title("what day is 2026-12-25")).toBe("Friday");
    expect(title("week of 2026-12-31")).toBe("Week 53");
  });

  it("finds weekdays relative to today", () => {
    expect(copy("next friday")).toBe("2026-11-06");
    expect(copy("last monday")).toBe("2026-10-26");
  });

  it("converts unix timestamps both ways", () => {
    expect(copy("unix 1700000000")).toBe("2023-11-14T22:13:20.000Z");
    expect(copy("unix 2026-01-01")).toBe("1767225600");
  });
});

describe("time zones", () => {
  it("converts a stated time and shows when the day changes", () => {
    expect(title("3pm utc in tokyo")).toBe("00:00 GMT+9 (+1 day)");
    expect(title("9am new york to london")).toMatch(/^14:00 GMT/);
  });

  it("answers 'now in' with the current time there", () => {
    expect(title("now in tokyo")).toBe("19:00 GMT+9");
  });

  it("follows daylight saving rules instead of fixed offsets", () => {
    // 2026-11-02 is after the US clocks went back, so New York is five hours behind London.
    expect(title("12:00 london to new york")).toBe("07:00 GMT-5");
  });
});

describe("number bases", () => {
  it("converts to the requested base and lists the others", () => {
    const result = first("255 to hex")!;
    expect(result.copy).toBe("0xff");
    expect(result.facts).toContainEqual(["Binary", "0b1111 1111"]);
    expect(copy("0b1010 to dec")).toBe("10");
  });

  it("does not claim a bare decimal number", () => {
    expect(runTools("255", env)).toBeNull();
  });

  it("rejects digits that do not belong to the base", () => {
    expect(runTools("0b102 to dec", env)).toBeNull();
  });
});

describe("colour", () => {
  it("converts hex to rgb and lists hsl and oklch", () => {
    const result = first("#ff8800")!;
    expect(result.copy).toBe("rgb(255 136 0)");
    expect(result.facts).toContainEqual(["HSL", "hsl(32 100% 50%)"]);
    expect(result.swatch).toBe("#ff8800");
  });

  it("converts back from hsl", () => {
    expect(copy("hsl(0 100% 50%)")).toBe("#ff0000");
  });

  it("round-trips through oklch", () => {
    expect(copy("oklch(62.8% 0.258 29.2)")).toBe("#ff0000");
  });

  it("scores contrast against the WCAG thresholds", () => {
    const result = first("contrast #000 #fff")!;
    expect(result.title).toBe("21 : 1");
    expect(result.facts).toContainEqual(["AAA text", "pass"]);
    expect(first("contrast #777 #888")!.facts).toContainEqual(["AA text", "fail"]);
  });
});

describe("text helpers", () => {
  it("counts words and reading time by the site's rule", () => {
    const words = Array.from({ length: 401 }, () => "word").join(" ");
    expect(title(`words ${words}`)).toBe("401 words · 3 min read");
    expect(title("words hi")).toBe("1 word · 1 min read");
  });

  it("describes long pasted text unasked, and leaves short text to search", () => {
    const pasted = Array.from({ length: 30 }, () => "lorem").join(" ");
    expect(first(pasted)?.id).toBe("text:paste");
    expect(runTools("lock free queue", env)).toBeNull();
  });

  it("slugifies the way the site does", () => {
    expect(copy("slug Café au lait: what's new?")).toBe("cafe-au-lait-whats-new");
  });

  it("converts case, splitting camelCase and punctuation into words", () => {
    expect(copy("snake parseHTTPResponse now")).toBe("parse_http_response_now");
    expect(copy("camel hello big world")).toBe("helloBigWorld");
    expect(copy("title the rust book of the year")).toBe("The Rust Book of the Year");
    expect(copy("constant max retry count")).toBe("MAX_RETRY_COUNT");
  });
});

describe("encoders", () => {
  it("round-trips base64 with non-ASCII text", () => {
    const encoded = copy("base64 héllo ✓")!;
    expect(encoded).toBe("aMOpbGxvIOKckw==");
    expect(copy(`base64 decode ${encoded}`)).toBe("héllo ✓");
  });

  it("rejects base64 that is not valid UTF-8 text", () => {
    expect(runTools("base64 decode ////", env)).toBeNull();
  });

  it("escapes URL components and HTML", () => {
    expect(copy("url encode a b&c=d/é")).toBe("a%20b%26c%3Dd%2F%C3%A9");
    expect(copy("url decode a%20b%26c")).toBe("a b&c");
    expect(copy("html escape <a href=\"x\">")).toBe("&lt;a href=&quot;x&quot;&gt;");
  });

  it("formats valid JSON and ignores invalid JSON", () => {
    expect(copy('json {"a":1,"b":[2]}')).toBe('{\n  "a": 1,\n  "b": [\n    2\n  ]\n}');
    expect(runTools("json {oops", env)).toBeNull();
  });

  it("generates a UUID from the injected source", () => {
    expect(copy("uuid")).toBe("00000000-0000-4000-8000-000000000000");
  });

  it("parses hash requests and hashes with the given digest", async () => {
    expect(parseHashRequest("sha256 of hello world")).toEqual({ algorithm: "SHA-256", text: "hello world" });
    expect(parseHashRequest("hash tables")).toEqual({ algorithm: "SHA-256", text: "tables" });
    const result = await hashResult({ algorithm: "SHA-256", text: "abc" }, (a, d) => crypto.subtle.digest(a, d));
    expect(result.copy).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

describe("how the palette uses answers", () => {
  it("marks command-style answers so a search that starts with a command word is not taken over", () => {
    expect(runTools("hash map", env)).toBeNull();
    expect(runTools("slug my post", env)?.commandLike).toBe(true);
    expect(runTools("2+2", env)?.commandLike).toBe(false);
  });

  it("lets a leading = ask for tools alone", () => {
    expect(runTools("= 6 * 7", env)).toMatchObject({ forced: true });
    expect(runTools("= 6 * 7", env)?.results[0].copy).toBe("42");
  });

  it("says nothing for ordinary searches", () => {
    for (const query of ["rust", "raft leader election", "posts about rust this month", "x", ""]) expect(runTools(query, env)).toBeNull();
  });
});
