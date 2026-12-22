import { Typeahead, type TypeaheadProps } from "../ui/Typeahead";

/** A page's own search box; `/` focuses it. */
export function PageSearch({ label, value, onChange, items, recentScope }: { label: string } & Pick<TypeaheadProps, "value" | "onChange" | "items" | "recentScope">) {
  return (
    <span className="xt-search">
      <Typeahead className="k-inp" placeholder={label} aria-label={label} data-page-filter value={value} onChange={onChange} items={items} recentScope={recentScope} />
      <kbd aria-hidden>/</kbd>
    </span>
  );
}
