/** What the browser kept as JSON, as a record of fields still to be checked one by one. An unreadable value is the same as none. */
export function storedRecord(raw: string | null): Record<string, unknown> {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
