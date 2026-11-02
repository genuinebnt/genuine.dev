/** Encoders and generators typed as commands: base64, URL escapes, HTML escapes, JSON, UUIDs and hashes. */

import type { ToolEnv, ToolResult } from "./types";

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
}

function base64ToUtf8(encoded: string): string | null {
  try {
    const normal = encoded.trim().replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(normal.padEnd(Math.ceil(normal.length / 4) * 4, "="));
    return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function unescapeHtml(text: string): string {
  return text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
}

function answer(id: string, title: string, sub: string, copy = title): ToolResult[] {
  return [{ id: `encode:${id}`, kind: "encode", title, sub, copy }];
}

/** The text after a command word, exactly as typed, or `null` when there is none. */
function argumentOf(raw: string, pattern: RegExp): string | null {
  const m = pattern.exec(raw.trimStart());
  return m && m[1] !== "" ? m[1] : null;
}

function singleLine(text: string): string {
  return text.replace(/\s*\n\s*/g, " ");
}

export function recogniseEncoding(raw: string, env: ToolEnv): ToolResult[] | null {
  const text = raw.trim();
  if (/^(?:uuid|guid)(?:\s*v?4)?$/i.test(text)) {
    const id = env.uuid();
    return answer("uuid", id, "a new random UUID (v4)");
  }

  const decodeBase64 = argumentOf(raw, /^(?:base64|b64)\s+(?:decode|d)\s+(\S[\s\S]*)$/i) ?? argumentOf(raw, /^(?:unbase64|b64d|decode base64)\s+(\S[\s\S]*)$/i);
  if (decodeBase64 !== null) {
    const decoded = base64ToUtf8(decodeBase64);
    return decoded === null ? null : answer("base64-decode", singleLine(decoded), "base64 decoded", decoded);
  }
  const encodeBase64 = argumentOf(raw, /^(?:base64|b64)\s+(?:encode\s+|e\s+)?(\S[\s\S]*)$/i);
  if (encodeBase64 !== null) return answer("base64-encode", utf8ToBase64(encodeBase64), "base64 encoded");

  const decodeUrl = argumentOf(raw, /^(?:url|uri)\s+decode\s+(\S[\s\S]*)$/i) ?? argumentOf(raw, /^(?:urldecode|decodeuri)\s+(\S[\s\S]*)$/i);
  if (decodeUrl !== null) {
    try {
      return answer("url-decode", decodeURIComponent(decodeUrl.replace(/\+/g, " ")), "URL decoded");
    } catch {
      return null;
    }
  }
  const encodeUrl = argumentOf(raw, /^(?:url|uri)\s+encode\s+(\S[\s\S]*)$/i) ?? argumentOf(raw, /^(?:urlencode|encodeuri)\s+(\S[\s\S]*)$/i);
  if (encodeUrl !== null) return answer("url-encode", encodeURIComponent(encodeUrl), "URL encoded (component)");

  const unescape = argumentOf(raw, /^(?:html\s+unescape|unescape\s+html|html\s+decode)\s+(\S[\s\S]*)$/i);
  if (unescape !== null) return answer("html-unescape", unescapeHtml(unescape), "HTML entities decoded");
  const escape = argumentOf(raw, /^(?:html\s+escape|escape\s+html|html\s+encode)\s+(\S[\s\S]*)$/i);
  if (escape !== null) return answer("html-escape", escapeHtml(escape), "HTML escaped");

  const json = argumentOf(raw, /^(?:json|format json|prettify json)\s+(\S[\s\S]*)$/i);
  if (json !== null) {
    try {
      const value: unknown = JSON.parse(json);
      const pretty = JSON.stringify(value, null, 2);
      const minified = JSON.stringify(value);
      return [{ id: "encode:json", kind: "encode", title: minified, sub: "valid JSON · ↵ copies it formatted", copy: pretty, facts: [["Minified", minified], ["Size", `${minified.length} chars`]] }];
    } catch {
      return null;
    }
  }
  return null;
}

// ── Hashes (asynchronous, so apart from the rest) ───────────────────────────

const ALGORITHMS: Record<string, "SHA-1" | "SHA-256" | "SHA-384" | "SHA-512"> = {
  sha1: "SHA-1", "sha-1": "SHA-1", sha256: "SHA-256", "sha-256": "SHA-256", sha384: "SHA-384", "sha-384": "SHA-384", sha512: "SHA-512", "sha-512": "SHA-512",
};

export type HashRequest = { algorithm: "SHA-1" | "SHA-256" | "SHA-384" | "SHA-512"; text: string };

/** "sha256 hello" or "hash hello" (SHA-256). */
export function parseHashRequest(raw: string): HashRequest | null {
  const named = /^(sha-?1|sha-?256|sha-?384|sha-?512)(?:\s+of)?\s+(\S[\s\S]*)$/i.exec(raw.trimStart());
  if (named) return { algorithm: ALGORITHMS[named[1].toLowerCase()], text: named[2] };
  const plain = /^hash\s+(\S[\s\S]*)$/i.exec(raw.trimStart());
  return plain ? { algorithm: "SHA-256", text: plain[1] } : null;
}

export async function hashResult({ algorithm, text }: HashRequest, digest: (algorithm: string, data: Uint8Array<ArrayBuffer>) => Promise<ArrayBuffer>): Promise<ToolResult> {
  const bytes = new Uint8Array(await digest(algorithm, new TextEncoder().encode(text)));
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return { id: "encode:hash", kind: "encode", title: hex, sub: `${algorithm} of the text`, copy: hex };
}
