/**
 * What a new document starts as, from the New document menu's choice (`/admin/new?…`).
 */

import type { EditDoc } from "../admin/types";
import { seriesTopic, type SeriesRecord } from "../series";
import type { WritingDefaults } from "../writingDefaults";
import { BLANK_DOC } from "./formState";

/** The bug-bounty write-up's sections, in the order a report reads. */
const BUG_BOUNTY_BODY = `:::callout info "Disclosure"
Reported to the vendor on YYYY-MM-DD; fixed and cleared for publication on YYYY-MM-DD.
:::

## Summary

One paragraph: what the bug was, where, and what it let an attacker do.

## Scope and setup

The program, the target and the tools.

## Finding the bug

## Reproduction

1. Step one
2. Step two

## Impact

## Fix and timeline
`;

export type NewDocumentChoice = {
  /** `?series=<slug>`: the next part of that series. */
  series: string | null;
  /** `?template=bug-bounty`. */
  template: string | null;
  /** A drafted body (from "✦ From an outline or notes"). */
  body: string | null;
  /** The body may hold words the owner did not write. */
  outside?: boolean;
  /** `?due=YYYY-MM-DD`: the draft's own deadline, set from the Calendar's quick add. */
  due?: string | null;
};

/** `defaults` are the owner's Writing defaults: where a post that is not a series part starts, and what its body starts with. */
export function newDocument(choice: NewDocumentChoice, series: SeriesRecord[], defaults?: WritingDefaults): EditDoc {
  const doc: EditDoc = { ...BLANK_DOC, metadata: {} };
  if (defaults?.default_topic) doc.metadata = { ...doc.metadata, topic: defaults.default_topic };
  if (defaults?.new_post_template) doc.body_markdown = defaults.new_post_template;
  const record = choice.series ? series.find((s) => s.slug === choice.series) : undefined;
  if (record) {
    doc.series = { slug: record.slug, name: record.name, part: record.parts.length + 1, label: null };
    const topic = seriesTopic(record);
    if (topic) doc.metadata = { ...doc.metadata, topic };
  }
  if (choice.template === "bug-bounty") {
    doc.body_markdown = BUG_BOUNTY_BODY;
    doc.metadata = { ...doc.metadata, tags: ["bug-bounty"] };
  }
  if (choice.body) doc.body_markdown = choice.body;
  if (choice.body && choice.outside) doc.metadata = { ...doc.metadata, imported: true };
  if (choice.due && /^\d{4}-\d{2}-\d{2}$/.test(choice.due)) doc.metadata = { ...doc.metadata, due: choice.due };
  return doc;
}
