import { describe, expect, it } from "vitest";
import { linkAddress } from "./linkTarget";

describe("linkAddress", () => {
    it("takes an address as it is written", () => {
        expect(linkAddress(" https://example.com/a ")).toBe("https://example.com/a");
        expect(linkAddress("/writing/a-post")).toBe("/writing/a-post");
        expect(linkAddress("#heading")).toBe("#heading");
        expect(linkAddress("mailto:someone@example.com")).toBe("mailto:someone@example.com");
    });

    it("adds the scheme a bare domain was typed without", () => {
        expect(linkAddress("example.com")).toBe("https://example.com");
        expect(linkAddress("www.rust-lang.fr/learn")).toBe("https://www.rust-lang.fr/learn");
        expect(linkAddress("docs.rs.io/tokio?q=1")).toBe("https://docs.rs.io/tokio?q=1");
    });

    it("reads names and file names as pages to look up", () => {
        for (const name of ["hazard pointers", "hazard-pointers", "node.js", "main.rs", "someone@example.com", ""]) expect(linkAddress(name)).toBeNull();
    });
});
