import Link from "next/link";
import type { DiscoverMap, MapPoint } from "../../lib/api";
import { neighbourRing, topicRegions } from "../../lib/discover";
import { topicCounts } from "../../lib/discoverFallback";
import { topicColor } from "../../lib/topic";
import { HideReadToggle, UnlessRead } from "./ReadFilter";
import EmptyState from "../ui/EmptyState";

/** Points stay this far inside the map's edges, so a dot and its label never clip. */
const INSET = 0.07;
const place = (value: number) => `${(INSET + value * (1 - 2 * INSET)) * 100}%`;
/** Past this far right, a point's label sits on its left so it stays on the map. */
const LABEL_FLIP = 0.55;
const span = (value: number) => `${value * (1 - 2 * INSET) * 200}%`;

/**
 * Every page placed on a map, each topic's patch shaded, the source ringed with its
 * neighbours. Placed by meaning (a PCA of the page vectors, computed by the backend)
 * when pages are embedded; otherwise by topic and shared tags (`topicMap`).
 */
export function MeaningMap({
  map,
  source,
  neighbours,
}: {
  map: DiscoverMap | null;
  source: string | undefined;
  neighbours: string[];
}) {
  if (!map) {
    return <EmptyState title="The map didn't load" text="The page list couldn't be fetched, so there is nothing to place. Reload to try again." />;
  }
  const byTopic = map.model === "topics";
  const near = new Set(neighbours);
  const sourcePoint = map.points.find((point) => point.slug === source);
  const neighbourPoints = map.points.filter((point) => near.has(point.slug));
  const ring = sourcePoint ? neighbourRing(sourcePoint, neighbourPoints) : null;
  const labelled: MapPoint[] = [...(sourcePoint ? [sourcePoint] : []), ...neighbourPoints.slice(0, 2)];

  return (
    <>
      <div className="dsc-map" aria-label={byTopic ? "Every page placed by topic" : "Every page placed by meaning"}>
        {topicRegions(map.points).map((region) => (
          <span key={region.topic} style={{ "--c": topicColor(region.topic) } as React.CSSProperties}>
            <span
              className="dsc-blob"
              style={{
                left: place(region.x - region.rx),
                top: place(region.y - region.ry),
                width: span(region.rx),
                height: span(region.ry),
              }}
            />
            <span className="dsc-blab dsc-topic" style={{ left: place(region.x - region.rx), top: place(region.y - region.ry * 1.7) }}>
              {region.topic}
            </span>
          </span>
        ))}
        {ring && (
          <span
            className="dsc-ring"
            style={{ left: place(ring.x - ring.rx), top: place(ring.y - ring.ry), width: span(ring.rx), height: span(ring.ry) }}
          />
        )}
        {map.points.map((point) => (
          <UnlessRead key={point.slug} slug={point.slug}>
            <Link
              href={point.href}
              data-tip={point.title}
              aria-label={point.title}
              className={`dsc-pt${point.slug === source ? " src" : near.has(point.slug) ? " nb" : ""}`}
              style={{ left: place(point.x), top: place(point.y), "--c": topicColor(point.topic || undefined) } as React.CSSProperties}
            />
          </UnlessRead>
        ))}
        {labelled.map((point) => (
          <span
            key={point.slug}
            className={`dsc-ptl${point.slug === source ? "" : " nb"}${point.x > LABEL_FLIP ? " left" : ""}`}
            style={{ left: place(point.x), top: place(point.y) }}
          >
            {point.title}
          </span>
        ))}
        <div className="dsc-map-ctl">
          <span className="k-cap">
            {map.points.length} pages{byTopic ? "" : ` · ${map.model}`}
          </span>
          <i />
          <HideReadToggle className="dsc-map-btn" label="Hide read" />
        </div>
      </div>
      <div className="dsc-leg">
        {topicCounts(map.points).map(({ topic, count }) => (
          <span key={topic} style={{ "--c": topicColor(topic) } as React.CSSProperties}>
            <i />
            {topic} · {count}
          </span>
        ))}
        <small>
          {byTopic ? "Placed by topic, and pages that share tags sit closer." : "Placed by what each page means."}
          {byTopic && " With an embedding provider set, the map places pages by meaning."}
        </small>
      </div>
    </>
  );
}
