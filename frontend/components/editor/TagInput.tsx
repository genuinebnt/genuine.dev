"use client";

import { useId, useMemo, useState } from "react";
import { Typeahead } from "../ui/Typeahead";

/**
 * Tags as chips: Enter or comma adds, Backspace on an empty box takes the last one back,
 * and known tags matching what's typed are offered underneath.
 */
export function TagInput({ tags, known, onChange, id }: { tags: string[]; known: string[]; onChange: (tags: string[]) => void; id?: string }) {
  const [draft, setDraft] = useState("");
  const listId = useId();
  const has = (tag: string) => tags.some((t) => t.toLowerCase() === tag.toLowerCase());
  const addAll = (raws: string[]) => {
    const fresh = raws.map((raw) => raw.trim().toLowerCase().replace(/\s+/g, "-")).filter((tag, index, all) => tag && !has(tag) && all.indexOf(tag) === index);
    if (fresh.length) onChange([...tags, ...fresh]);
    setDraft("");
  };
  const add = (raw: string) => addAll([raw]);
  const query = draft.trim().toLowerCase();
  const unused = useMemo(() => known.filter((tag) => !tags.some((t) => t.toLowerCase() === tag.toLowerCase())).map((tag) => ({ value: tag })), [known, tags]);
  const suggestions = known.filter((tag) => !has(tag) && tag.toLowerCase().includes(query)).slice(0, query ? 6 : 10);

  return (
    <>
      <div className="ed-tags">
        {tags.map((tag) => (
          <span key={tag} className="k-chip sm on">
            <span data-tip={tag}>{tag}</span>
            <button
              type="button"
              aria-label={`Remove ${tag}`}
              onClick={(event) => {
                // From the keyboard the focus would go with the chip; a finger keeps its place, with no keyboard popping up.
                if (event.detail === 0) event.currentTarget.closest(".ed-tags")?.querySelector("input")?.focus();
                onChange(tags.filter((t) => t !== tag));
              }}
            >
              ×
            </button>
          </span>
        ))}
        <Typeahead
          id={id}
          type="text"
          value={draft}
          items={unused}
          onSubmit={add}
          placeholder={tags.length ? "" : "atomics, lock-free"}
          aria-label="Add a tag"
          aria-controls={listId}
          onChange={(text) => (text.includes(",") ? addAll(text.split(",")) : setDraft(text))}
          onKeyDown={(event) => {
            if (event.key === "Backspace" && !draft && tags.length) {
              onChange(tags.slice(0, -1));
            }
          }}
          onBlur={() => draft.trim() && add(draft)}
        />
      </div>
      {suggestions.length > 0 && (
        <div className="chips" id={listId}>
          {suggestions.map((tag) => (
            <button key={tag} type="button" className="k-chip sm" onClick={() => add(tag)}>
              + {tag}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
