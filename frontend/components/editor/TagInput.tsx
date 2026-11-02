"use client";

import { useId, useState } from "react";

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
  const suggestions = known.filter((tag) => !has(tag) && tag.toLowerCase().includes(query)).slice(0, query ? 6 : 10);

  return (
    <>
      <div className="ed-tags">
        {tags.map((tag) => (
          <span key={tag} className="k-chip sm on">
            <span data-tip={tag}>{tag}</span>
            <button type="button" aria-label={`Remove ${tag}`} onClick={() => onChange(tags.filter((t) => t !== tag))}>
              ×
            </button>
          </span>
        ))}
        <input
          id={id}
          value={draft}
          placeholder={tags.length ? "" : "atomics, lock-free"}
          aria-label="Add a tag"
          aria-controls={listId}
          onChange={(event) => (event.target.value.includes(",") ? addAll(event.target.value.split(",")) : setDraft(event.target.value))}
          onKeyDown={(event) => {
            if (event.key === "Enter" && draft.trim()) {
              event.preventDefault();
              add(draft);
            } else if (event.key === "Backspace" && !draft && tags.length) {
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
