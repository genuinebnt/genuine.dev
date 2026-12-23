import { Typeahead, type TypeaheadProps } from "../ui/Typeahead";

/** The field that finds something on a phone's page: as wide as the page, with its magnifier in the section's colour. */
export function FindField(props: TypeaheadProps) {
  return (
    <label className="pa-find">
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
        <circle cx="7" cy="7" r="4.5" />
        <path d="M10.5 10.5 14 14" />
      </svg>
      <Typeahead enterKeyHint="search" {...props} />
    </label>
  );
}
