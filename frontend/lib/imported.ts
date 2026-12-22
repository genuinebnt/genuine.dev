/**
 * Whether a document's words may be someone else's: it, or code in it, was imported from a file or a gist, and the owner has not
 * published it since. The server keeps the mark in the document's metadata (`domain/metadata_registry.rs`, `IMPORTED`).
 */
export const holdsImportedWords = (doc: { status: string; metadata?: Record<string, unknown> | null }): boolean => doc.status !== "published" && doc.metadata?.imported === true;
