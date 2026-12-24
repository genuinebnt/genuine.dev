"use client";

import { useMemo, useState } from "react";
import { rankSuggestions, type Suggestion } from "../../lib/search/suggest";
import { Typeahead } from "../ui/Typeahead";
import CloseIcon from "../ui/CloseIcon";

const NO_OFFERS: string[] = [];

/**
 * A list of short values as chips: Enter or comma adds, Backspace on an empty box takes the last one back, and what is known is
 * suggested as you type. `offers` are a few worth adding, one press each. With `onlyKnown` a value must be one of `items`, and what
 * is typed takes the closest of them.
 */
export function ChipField({
  id,
  label,
  placeholder,
  values,
  items,
  offers = NO_OFFERS,
  onlyKnown = false,
  max = Infinity,
  onChange,
}: {
  id?: string;
  /** What one of them is called, as in "Add a tag". */
  label: string;
  placeholder: string;
  values: string[];
  /** Keep the array stable: the suggestions are indexed once per list. */
  items: Suggestion[];
  offers?: string[];
  onlyKnown?: boolean;
  max?: number;
  onChange: (values: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const has = (value: string) => values.some((known) => known.toLowerCase() === value.toLowerCase());
  const nameOf = useMemo(() => {
    const names = new Map(items.map((item) => [item.value, item.label ?? item.value]));
    return (value: string) => names.get(value) ?? value;
  }, [items]);
  const unused = useMemo(() => items.filter((item) => !values.some((value) => value.toLowerCase() === item.value.toLowerCase())), [items, values]);

  const meant = (typed: string): string => {
    if (!onlyKnown) return typed.trim().toLowerCase().replace(/\s+/g, "-");
    return items.some((item) => item.value === typed) ? typed : (rankSuggestions(unused, typed, 1)[0]?.value ?? "");
  };
  const add = (typed: string[]) => {
    const fresh = typed.filter((text) => text.trim()).map(meant).filter((value, index, all) => value && !has(value) && all.indexOf(value) === index);
    if (fresh.length) onChange([...values, ...fresh].slice(0, max));
    setDraft("");
  };

  return (
    <div className="ed-chips">
      {values.map((value) => (
        <span key={value} className="k-chip sm on">
          <span data-tip={nameOf(value)}>{nameOf(value)}</span>
          <button
            type="button"
            aria-label={`Remove ${nameOf(value)}`}
            onClick={(event) => {
              // From the keyboard the focus would go with the chip; a finger keeps its place, with no keyboard popping up.
              if (event.detail === 0) event.currentTarget.closest(".ed-chips")?.querySelector("input")?.focus();
              onChange(values.filter((other) => other !== value));
            }}
          >
            <CloseIcon size={14} />
          </button>
        </span>
      ))}
      {values.length < max && (
        <Typeahead
          id={id}
          type="text"
          value={draft}
          items={unused}
          onSubmit={(text) => add([text])}
          placeholder={values.length ? "Add" : placeholder}
          aria-label={label}
          // A title may hold a comma; a value that may be anything ends at one.
          onChange={(text) => (!onlyKnown && text.includes(",") ? add(text.split(",")) : setDraft(text))}
          onKeyDown={(event) => {
            if (event.key === "Backspace" && !draft && values.length) onChange(values.slice(0, -1));
          }}
          // A half-typed title is not a choice, so leaving the box only keeps what may be anything.
          onBlur={() => (onlyKnown ? setDraft("") : add([draft]))}
        />
      )}
      {offers.length > 0 && (
        <span className="ed-chips-offer" data-cloud="">
          {offers.map((offer) => (
            <button key={offer} type="button" aria-label={`Add ${nameOf(offer)}`} onClick={() => add([offer])}>
              + {nameOf(offer)}
            </button>
          ))}
        </span>
      )}
    </div>
  );
}
