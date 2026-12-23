import type { CSSProperties } from "react";

const fnc = { "--c": "var(--fnc)" } as CSSProperties;

/** One choice out of a few, in the colour of Analytics. `names` says what each is called, in the order they stand. */
export default function Segments<Name extends string>({ label, names, value, onChange, className }: { label: string; names: Record<Name, string>; value: Name; onChange: (name: Name) => void; className?: string }) {
  return (
    <div className={className ? `k-seg ${className}` : "k-seg"} role="group" aria-label={label}>
      {(Object.keys(names) as Name[]).map((name) => (
        <button key={name} type="button" className={name === value ? "on" : ""} aria-pressed={name === value} style={fnc} onClick={() => onChange(name)}>
          {names[name]}
        </button>
      ))}
    </div>
  );
}
