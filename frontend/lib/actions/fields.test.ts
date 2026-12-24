// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { fieldInWords, fillField, openFields, registerField, undoFilled, type Control, type Field } from "./fields";
import { nativeControl } from "./nativeControl";
import { fieldProps } from "../fieldKinds";

const releases: (() => void)[] = [];
afterEach(() => {
  releases.splice(0).forEach((release) => release());
  document.body.replaceChildren();
});

const register = (field: Partial<Field> & { control: Field["control"] }) => void releases.push(registerField({ id: "name", label: "Name", ownersReason: null, ...field }));

/** A choice held in a variable, as a form holds it. */
function choice(value: string, over: Partial<Extract<Control, { kind: "choice" }>> = {}): () => Control {
  const held = { value };
  return () => ({ kind: "choice", value: held.value, choices: [{ value: "a", label: "First" }, { value: "b", label: "Second" }], set: (next) => void (held.value = next), ...over });
}

function input(attributes: Record<string, string>): HTMLElement {
  const root = document.body.appendChild(document.createElement("div"));
  const field = root.appendChild(document.createElement("input"));
  for (const [name, value] of Object.entries(attributes)) field.setAttribute(name, value);
  return root;
}

describe("filling in a field as the assistant", () => {
  it("types the value in, says what was there, and one Undo puts back what the owner had", () => {
    const control = choice("a");
    register({ control });
    expect(fillField("name", "b")).toEqual({ ok: true, was: "a", now: "b" });
    undoFilled("name");
    expect(control()).toMatchObject({ value: "a" });
  });

  it("goes back to the owner's value after it was filled in twice", () => {
    const root = input({ type: "text", value: "mine" });
    register({ control: () => nativeControl(root) });
    fillField("name", "one");
    fillField("name", "two");
    undoFilled("name");
    expect(root.querySelector("input")!.value).toBe("mine");
  });

  it("refuses a value that is not one of the choices", () => {
    register({ control: choice("a") });
    expect(fillField("name", "z")).toEqual({ ok: false, message: "It is one of a, b." });
  });

  it("says so when the form did not take the value", () => {
    register({ control: choice("a", { set: () => undefined }) });
    expect(fillField("name", "b")).toMatchObject({ ok: false });
  });

  it("leaves a field that only the owner sets, and gives the reason", () => {
    const control = choice("a");
    register({ control, ownersReason: "Yours." });
    expect(fillField("name", "b")).toEqual({ ok: false, message: "Yours." });
    expect(control()).toMatchObject({ value: "a" });
    expect(openFields().map(fieldInWords)).toMatchObject([{ value: "a", can_fill: false }]);
  });
});

describe("a password or a key", () => {
  it.each([
    ["the kind for passwords, even while it is shown as text", { ...fieldProps("password"), type: "text" }],
    ["the kind for keys", { ...fieldProps("secret"), type: "text" }],
    ["a password type with no kind", { type: "password" }],
    ["a one-time code", { type: "text", autocomplete: "one-time-code" }],
  ])("is said to be there and is never read or filled in: %s", (_, attributes) => {
    const plain = Object.fromEntries(Object.entries(attributes).map(([name, value]) => [name.toLowerCase(), String(value)]));
    const root = input({ ...plain, value: "hunter2" });
    register({ control: () => nativeControl(root) });
    expect(JSON.stringify(openFields().map(fieldInWords))).not.toContain("hunter2");
    expect(openFields().map(fieldInWords)).toEqual([{ field: "name", label: "Name", kind: "secret", can_fill: false }]);
    expect(fillField("name", "x")).toMatchObject({ ok: false });
    expect(root.querySelector("input")!.value).toBe("hunter2");
  });

  it("makes the whole field secret when it stands beside a plain one", () => {
    const root = input({ type: "text", value: "client" });
    root.append(input({ type: "password", value: "hunter2" }));
    expect(nativeControl(root)).toEqual({ kind: "secret" });
  });
});
