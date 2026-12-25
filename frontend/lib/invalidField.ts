/** What is wrong with a field the browser would not send, said the way the site says things; the browser's own words when it is none of these. */
export function invalidFieldWords(field: { type: string; validity: Pick<ValidityState, "valueMissing" | "typeMismatch">; validationMessage: string }): string {
  if (field.validity.valueMissing) return field.type === "email" ? "Type your email address first." : field.type === "checkbox" ? "Tick this first." : "This is still empty.";
  if (field.validity.typeMismatch && field.type === "email") return "An email address looks like name@example.com.";
  if (field.validity.typeMismatch && field.type === "url") return "A web address starts with https://.";
  return field.validationMessage;
}
