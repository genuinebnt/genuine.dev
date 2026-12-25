import { expect, it } from "vitest";
import { invalidFieldWords } from "./invalidField";

const field = (type: string, wrong: "valueMissing" | "typeMismatch" | null) => ({
  type,
  validity: { valueMissing: wrong === "valueMissing", typeMismatch: wrong === "typeMismatch" },
  validationMessage: "Please shorten this text.",
});

it("says what an empty or a half-typed field needs", () => {
  expect(invalidFieldWords(field("email", "typeMismatch"))).toBe("An email address looks like name@example.com.");
  expect(invalidFieldWords(field("url", "typeMismatch"))).toBe("A web address starts with https://.");
  expect(invalidFieldWords(field("text", "valueMissing"))).toBe("This is still empty.");
});

it("keeps the browser's words for a rule it has none for", () => {
  expect(invalidFieldWords(field("text", null))).toBe("Please shorten this text.");
});
