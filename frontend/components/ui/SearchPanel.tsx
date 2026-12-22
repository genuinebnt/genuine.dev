import type { CSSProperties, FormHTMLAttributes, ReactNode } from "react";

/**
 * The search panel under a page's title (board `Discover`, `.qbox`): the field in a tinted frame with its Find
 * button. A page passes its accent and its own field, so every such panel looks and sizes the same.
 */
export default function SearchPanel({
  accent,
  className,
  children,
  ...form
}: FormHTMLAttributes<HTMLFormElement> & { accent: string; children: ReactNode }) {
  return (
    <form {...form} className={className ? `k-qbox ${className}` : "k-qbox"} role="search" style={{ "--c": accent } as CSSProperties}>
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
        <circle cx="7" cy="7" r="4.5" />
        <path d="M10.5 10.5 14 14" />
      </svg>
      {children}
      <button className="k-btn go" type="submit">
        Find
      </button>
    </form>
  );
}
