import { describe, expect, it } from "vitest";
import { numbersIn } from "./codeNumbers";

const said = (line: string) => numbersIn(line).map(({ start, end, value, note }) => [line.slice(start, end), value, note]);

describe("numbersIn", () => {
  it("works out a shift, and says which power and size it is", () => {
    expect(said("while conn.recv(1 << 20):")).toEqual([["1 << 20", "1,048,576", "2²⁰, 1 MiB"]]);
    expect(said("let cap = 3u64 << 30;")).toEqual([["3u64 << 30", "3,221,225,472", "3 GiB"]]);
  });

  it("reads hexadecimal and binary, with underscores and a type", () => {
    expect(said("ssthresh >= 0x7FFFFFFF else")).toEqual([["0x7FFFFFFF", "2,147,483,647", "the largest i32"]]);
    expect(said("let mask = 0xFFFF_FFFFu32;")).toEqual([["0xFFFF_FFFFu32", "4,294,967,295", "the largest u32"]]);
    expect(said("0b1010_0000")).toEqual([["0b1010_0000", "160", ""]]);
    expect(said("0xFFF")).toEqual([["0xFFF", "4,095", "2¹² − 1"]]);
  });

  it("puts the thousands of a very long number apart", () => {
    expect(said("sleep(1735030000)")).toEqual([["1735030000", "1,735,030,000", ""]]);
    expect(said("max: 9007199254740993n")).toEqual([["9007199254740993n", "9,007,199,254,740,993", ""]]);
  });

  it("leaves small numbers alone", () => {
    expect(said("x = 1 << 3; y = 0x0F; port = 65535; year = 2026;")).toEqual([]);
  });

  it("leaves a shift alone when a sum changes what is shifted", () => {
    expect(said("1 << 20 - 1")).toEqual([]);
    expect(said("2 + 1 << 20")).toEqual([]);
    expect(said("// 1 << 20")).toEqual([["1 << 20", "1,048,576", "2²⁰, 1 MiB"]]);
    expect(said("(1 << 20) - 1")).toEqual([["1 << 20", "1,048,576", "2²⁰, 1 MiB"]]);
  });

  it("does not take names, versions, ids and hashes for numbers", () => {
    expect(said("a1234567 1234567.5 12345678-90ab x1 << 20 #1234567 v1.2.3456789")).toEqual([]);
    expect(said("0x9f86d081884c7d659a2feaa0c55ad015")).toEqual([]);
    expect(said("00012345678")).toEqual([]);
  });
});
