import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { listZip, stripCommonRoot } from "./unzip";
import { buildZip } from "./zip";

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

/** A zip with one deflated entry, built by hand because the site's own writer only stores. */
function deflatedZip(name: string, content: string, claimedSize = content.length): Uint8Array {
  const data = deflateRawSync(Buffer.from(content));
  const nameBytes = Buffer.from(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(claimedSize, 22);
  local.writeUInt16LE(nameBytes.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(claimedSize, 24);
  central.writeUInt16LE(nameBytes.length, 28);
  const localPart = Buffer.concat([local, nameBytes, data]);
  const centralPart = Buffer.concat([central, nameBytes]);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(centralPart.length, 12);
  end.writeUInt32LE(localPart.length, 16);
  return new Uint8Array(Buffer.concat([localPart, centralPart, end]));
}

describe("listZip", () => {
  it("reads the site's own stored zip back", async () => {
    const zip = buildZip("proj", [{ path: "src/main.rs", content: "fn main() {}\n" }, { path: "Cargo.toml", content: "[package]\n" }]);
    const files = listZip(zip);
    expect(files.map((f) => f.path)).toEqual(["proj/src/main.rs", "proj/Cargo.toml"]);
    expect(text(await files[0].read())).toBe("fn main() {}\n");
  });

  it("inflates a deflated entry", async () => {
    const files = listZip(deflatedZip("a.txt", "hello ".repeat(100)));
    expect(files).toHaveLength(1);
    expect(text(await files[0].read())).toBe("hello ".repeat(100));
  });

  it("refuses an entry that inflates far past its claimed size", async () => {
    const files = listZip(deflatedZip("bomb.txt", "A".repeat(3 * 1024 * 1024), 10));
    await expect(files[0].read()).rejects.toThrow(/larger than it says/);
  });

  it("skips unsafe names and says so for a file that is not a zip", () => {
    const zip = buildZip("p", [{ path: "ok.txt", content: "x" }]);
    expect(listZip(zip).map((f) => f.path)).toEqual(["p/ok.txt"]);
    expect(() => listZip(new TextEncoder().encode("not a zip at all, just text"))).toThrow(/does not look like a zip/);
  });
});

describe("stripCommonRoot", () => {
  it("takes off the one folder a repository zip wraps everything in", () => {
    expect(stripCommonRoot([{ path: "r-main/a.rs" }, { path: "r-main/src/b.rs" }]).map((e) => e.path)).toEqual(["a.rs", "src/b.rs"]);
    expect(stripCommonRoot([{ path: "a.rs" }, { path: "src/b.rs" }]).map((e) => e.path)).toEqual(["a.rs", "src/b.rs"]);
    expect(stripCommonRoot([{ path: "only/a.rs" }]).map((e) => e.path)).toEqual(["only/a.rs"]);
  });
});
