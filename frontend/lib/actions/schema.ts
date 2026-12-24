import type { Property, Schema } from "./types";

function fits(value: unknown, property: Property): boolean {
  if (property.enum && !property.enum.includes(value as string)) return false;
  switch (property.type) {
    case "string":
      return typeof value === "string";
    case "boolean":
      return typeof value === "boolean";
    case "integer":
      return Number.isInteger(value);
    case "array":
      return Array.isArray(value) && value.length <= (property.maxItems ?? Infinity) && (!property.items || value.every((item) => typeof item === "string"));
    case "object":
      return typeof value === "object" && value !== null && !Array.isArray(value);
    default:
      return true;
  }
}

const words = ({ type, items, maxItems }: Property) => {
  if (type === "array") return `a list of ${maxItems ? `at most ${maxItems} ` : ""}${items ? "texts" : "items"}`;
  return type === "integer" || type === "object" ? `an ${type}` : `a ${type}`;
};

/** Why `input` is not what `schema` asks for, or null when it is. */
export function invalidInput(schema: Schema, input: unknown): string | null {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return "The arguments must be an object.";
  const given = input as Record<string, unknown>;
  const missing = (schema.required ?? []).find((name) => given[name] === undefined);
  if (missing) return `\`${missing}\` is required.`;
  for (const [name, value] of Object.entries(given)) {
    if (value === undefined) continue;
    const property = schema.properties[name];
    if (!property) return `There is no argument called \`${name}\`.`;
    if (!fits(value, property)) return `\`${name}\` is not ${property.enum ? `one of ${property.enum.join(", ")}` : words(property)}.`;
  }
  return null;
}
