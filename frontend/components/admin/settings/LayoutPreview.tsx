import { framePreview, type PreviewBlock, type SiteLayout } from "../../../lib/siteLayout";

/** The window the preview is drawn for: the owner's laptop, where the three frames differ most. */
const PREVIEW_WINDOW = 1512;

function Mini({ label, blocks }: { label: string; blocks: PreviewBlock[] }) {
  return (
    <div>
      <span>{label}</span>
      <div className="set-lay-mini" role="img" aria-label={`${label}: ${blocks.map((block) => `${block.role} ${Math.round(block.width)} px`).join(", ")}`}>
        {blocks.map((block, index) => (
          <i
            key={index}
            data-role={block.role}
            style={{ insetInlineStart: `${(block.left / PREVIEW_WINDOW) * 100}%`, width: `${(block.width / PREVIEW_WINDOW) * 100}%` }}
          />
        ))}
      </div>
    </div>
  );
}

/** Board 17: the three page frames side by side, drawn from the widths being set so the sliders move them live. */
export function LayoutPreview({ layout }: { layout: SiteLayout }) {
  const frames = framePreview(layout, PREVIEW_WINDOW);
  return (
    <div className="set-lay-pv">
      <Mini label="READ · ARTICLE" blocks={frames.read} />
      <Mini label="PANELS · WRITING" blocks={frames.panels} />
      <Mini label="PLAIN · HOME" blocks={frames.plain} />
    </div>
  );
}
