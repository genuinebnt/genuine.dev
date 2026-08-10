"use client";

/**
 * The index pages' primary control: a full-width search field under the page
 * title, where a row of stat squares used to sit.
 *
 * Those squares were counts you couldn't act on and a filter you couldn't see the
 * name of; the counts now ride on the filter chips below this, which say what they
 * filter by.
 */
export function WideSearch({
  value,
  onChange,
  placeholder,
  label,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  label: string;
}) {
  return (
    <div className={`wide-search${value ? " is-active" : ""}`}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input
        type="search"
        value={value}
        placeholder={placeholder}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
      />
      {value ? (
        <button type="button" className="wide-search-clear" onClick={() => onChange("")}>
          clear
        </button>
      ) : (
        <span className="wide-search-kbd" aria-hidden>
          ⌘K
        </span>
      )}
    </div>
  );
}
