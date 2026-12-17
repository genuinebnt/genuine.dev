import { describe, expect, it } from "vitest";
import { buildZip, copyAllText, zipFileName } from "./zip";

/** Reads the stored entries back out of a zip, the way an unzip tool would. */
function readZip(bytes: Uint8Array): { name: string; text: string; crc: number }[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.length - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const out = [];
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const crc = view.getUint32(at + 16, true);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const localAt = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    expect(view.getUint32(localAt, true)).toBe(0x04034b50);
    const dataAt = localAt + 30 + view.getUint16(localAt + 26, true) + view.getUint16(localAt + 28, true);
    out.push({ name, crc, text: new TextDecoder().decode(bytes.subarray(dataAt, dataAt + size)) });
    at += 46 + nameLength;
  }
  return out;
}

describe("buildZip", () => {
  it("puts every file under the project's root folder, text intact", () => {
    const zip = buildZip(
      "msqueue",
      [
        { path: "Cargo.toml", content: "[package]\nname = \"msqueue\"\n" },
        { path: "src/main.rs", content: "fn main() { println!(\"héllo\"); }\n" },
      ],
      new Date(2026, 11, 18, 3, 12, 10),
    );
    const entries = readZip(zip);
    expect(entries.map((e) => e.name)).toEqual(["msqueue/Cargo.toml", "msqueue/src/main.rs"]);
    expect(entries[1].text).toBe("fn main() { println!(\"héllo\"); }\n");
  });

  it("stores the standard CRC-32 of the data", () => {
    // CRC-32 of "123456789" is the textbook check value.
    const [entry] = readZip(buildZip("p", [{ path: "a", content: "123456789" }]));
    expect(entry.crc).toBe(0xcbf43926);
  });

  it("makes a valid empty zip", () => {
    expect(readZip(buildZip("p", []))).toEqual([]);
  });
});

describe("copy and file name", () => {
  it("copies every file as plain text under its path", () => {
    expect(copyAllText([{ path: "a.rs", content: "A" }, { path: "b/c.rs", content: "C" }])).toBe(
      "--- a.rs ---\nA\n\n--- b/c.rs ---\nC",
    );
  });

  it("names the download after the title", () => {
    expect(zipFileName("The Michael–Scott queue")).toBe("the-michael-scott-queue.zip");
    expect(zipFileName("???")).toBe("project.zip");
  });
});
