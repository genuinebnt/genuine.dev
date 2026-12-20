import { HOME_SECTION_LABELS, HOME_SECTION_NOTES, type HomeLayout } from "../../../lib/homeLayout";

/** Board 29 (M289): Home drawn as blocks in the order being set, so a reorder or a hidden section shows at once. */
export function HomePreview({ layout }: { layout: HomeLayout }) {
  const shown = layout.sections.filter((section) => section.on);
  return (
    <div className="set-hp" role="img" aria-label={`Home, top to bottom: ${shown.map((section) => HOME_SECTION_LABELS[section.key]).join(", ")}`}>
      {shown.map((section) => (
        <div key={section.key} className="set-hp-b" data-key={section.key} data-style={section.style}>
          <b>{HOME_SECTION_LABELS[section.key]}</b>
          <span>{HOME_SECTION_NOTES[section.key]}</span>
          <i />
        </div>
      ))}
      {shown.length === 0 && <span className="set-hp-none">Nothing to show</span>}
    </div>
  );
}
