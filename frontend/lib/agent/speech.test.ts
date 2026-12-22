import { describe, expect, it } from "vitest";
import { encodeWav, insertWords, microphoneProblem } from "./speech";

describe("encodeWav", () => {
  it("writes the header the server checks and clips what is too loud", () => {
    const wav = new DataView(encodeWav(new Float32Array([0, 1, -2])));
    const text = (at: number, length: number) => String.fromCharCode(...new Uint8Array(wav.buffer, at, length));
    expect([text(0, 4), text(8, 8), text(36, 4)]).toEqual(["RIFF", "WAVEfmt ", "data"]);
    expect([wav.getUint16(20, true), wav.getUint16(22, true), wav.getUint32(24, true), wav.getUint16(34, true)]).toEqual([1, 1, 16_000, 16]);
    expect(wav.getUint32(40, true)).toBe(6);
    expect([44, 46, 48].map((at) => wav.getInt16(at, true))).toEqual([0, 32_767, -32_767]);
  });
});

describe("insertWords", () => {
  it("spaces what was said from what was typed", () => {
    expect(insertWords("", 0, "Hello there.")).toEqual({ text: "Hello there.", caret: 12 });
    expect(insertWords("Draw this", 9, "on the left")).toEqual({ text: "Draw this on the left", caret: 21 });
    expect(insertWords("Draw , please", 5, "it")).toEqual({ text: "Draw it, please", caret: 7 });
    expect(insertWords("Draw please", 5, "it")).toEqual({ text: "Draw it please", caret: 7 });
  });
});

describe("microphoneProblem", () => {
  it("tells a refusal from a microphone that is missing", () => {
    expect(microphoneProblem(new DOMException("", "NotAllowedError"))).toMatch(/blocked/);
    expect(microphoneProblem(new DOMException("", "NotFoundError"))).toMatch(/No microphone/);
    expect(microphoneProblem(new Error("?"))).toMatch(/could not be opened/);
  });
});
