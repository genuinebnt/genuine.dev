import { describe, expect, it } from "vitest";
import type { LookupAnswer } from "../referenceLookup";
import { ecosystemOf, importedPackages, shortVersion, stampRows, stampSentence } from "./versionStamp";

const rust = `
use std::sync::Arc;
use tokio::sync::{Mutex, mpsc};
pub use serde::Serialize;
use crossbeam_epoch as epoch;
use crate::queue::Queue;
extern crate rand;

#[tokio::main]
async fn main() {}
`;

describe("importedPackages", () => {
  it("reads Rust crates from use, extern crate and attribute paths, skipping std and the crate's own modules", () => {
    expect(importedPackages(rust, "rust").map((entry) => entry.name)).toEqual(["tokio", "serde", "crossbeam_epoch", "rand"]);
  });

  it("reads npm packages from import, require and dynamic import, with scopes and subpaths, skipping relative paths and Node's own", () => {
    const code = `import React from "react";
import { z } from "zod/v4";
import type { Foo } from "@scope/pkg/deep";
import fs from "node:fs";
import path from "path";
import "./local";
const lodash = require('lodash');
const lazy = await import("chart.js");`;
    expect(importedPackages(code, "ts").map((entry) => entry.name)).toEqual(["react", "zod", "@scope/pkg", "lodash", "chart.js"]);
  });

  it("gives nothing for a language the lookup has no registry for", () => {
    expect(ecosystemOf("python")).toBeNull();
    expect(importedPackages("import requests", "python")).toEqual([]);
  });
});

describe("shortVersion", () => {
  it("keeps the release line and any pre-release tail", () => {
    expect(shortVersion("1.44.2")).toBe("1.44");
    expect(shortVersion("0.9.1")).toBe("0.9");
    expect(shortVersion("2.0.0-rc.1")).toBe("2.0-rc.1");
  });
});

describe("the stamp", () => {
  const packages = [
    { ecosystem: "crates" as const, name: "tokio" },
    { ecosystem: "crates" as const, name: "serde" },
    { ecosystem: "crates" as const, name: "ghost" },
  ];
  const answer = (patch: Partial<LookupAnswer>): LookupAnswer => ({ key: "k", status: "found", title: "", author: "", url: null, note: "", version: null, ...patch });

  it("names only the packages whose version was found", () => {
    const rows = stampRows(packages, [answer({ title: "tokio", version: "1.44.2" }), answer({ status: "not_found" }), answer({ status: "unavailable" })]);
    expect(stampSentence(rows)).toBe("Tested with tokio 1.44");
    expect(rows.map((row) => row.status)).toEqual(["stamped", "no-version", "no-version"]);
  });

  it("writes nothing when no version was found", () => {
    expect(stampSentence(stampRows(packages, ["asking", undefined, answer({})]))).toBe("");
  });
});
