"use client";

import { copyWithToast } from "../../../lib/copyCheck";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLoadError } from "../../../hooks/useLoadError";
import { failureReason, uploadImage } from "../../../lib/admin/client";
import {
  deleteMedia,
  findImages,
  formatBytes,
  IMAGE_ACCEPT,
  IMAGE_SORTS,
  imageDimensions,
  imageFileProblem,
  listImageUses,
  listMedia,
  placesInWords,
  thumbnail,
  totalBytes,
  type ImageFilter,
  type ImageSort,
  type ImageUse,
  type MediaAsset,
} from "../../../lib/admin/media";
import { showTrashedToast } from "../../../lib/admin/trash";
import { hasSession } from "../../../lib/auth";
import { formatDay } from "../../../lib/dates";
import { placeHref } from "../../../lib/editor/placeHref";
import { useMediaQuery } from "../../../lib/phone";
import { showToast } from "../../../lib/toast";
import EmptyState from "../../ui/EmptyState";
import { Select } from "../../ui/Select";
import AskAssistant from "../assistant/AskAssistant";
import Sheet from "../../ui/Sheet";
import { Typeahead } from "../../ui/Typeahead";
import LoadError from "../LoadError";
import Segmented from "../../ui/Segmented";
import { useChangedMark, useSiteChanges } from "../../../hooks/useSiteChanges";
import { plural } from "../../../lib/plural";
import { choicesOf, usePageList } from "@/lib/actions/lists";
import ErrorNote from "../../ui/ErrorNote";
import { RowsWaiting } from "../../ui/Skeleton";

/** Where the page stacks its columns: the details open in a sheet instead of under a long grid. */
const STACKED_QUERY = "(max-width: 900px)";
const PAGE_SIZE = 24;
const USE_COLUMNS = { "--cols": "minmax(0,1fr) auto" } as CSSProperties;

/** Library → Images (docs/redesign `AdminTools`, section 3): every upload, and where it is shown. */
export default function ImagesBoard() {
  const changed = useChangedMark();
  const router = useRouter();
  const phone = useMediaQuery(STACKED_QUERY);
  const file = useRef<HTMLInputElement>(null);
  const [assets, setAssets] = useState<MediaAsset[] | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ImageFilter>("all");
  const [sort, setSort] = useState<ImageSort>("newest");
  const [shown, setShown] = useState(PAGE_SIZE);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { reason: loadError, failed, loaded } = useLoadError();

  const load = useCallback(
    () =>
      listMedia().then((found) => {
        loaded();
        setAssets(found);
      }, failed),
    [failed, loaded],
  );
  useSiteChanges(["media", "documents"], load);
  useEffect(() => {
    if (!hasSession()) {
      router.push("/admin/login");
      return;
    }
    void load();
  }, [load, router]);

  const names = useMemo(() => (assets ?? []).map((asset) => ({ value: asset.original_name })), [assets]);
  const found = useMemo(() => findImages(assets ?? [], query, filter, sort), [assets, query, filter, sort]);
  const unused = useMemo(() => (assets ?? []).filter((asset) => asset.unused), [assets]);
  // The first image is open beside the grid until another is picked; on a phone nothing opens by itself.
  const open = found.find((asset) => asset.url === picked) ?? (phone ? undefined : found[0]);

  const count = (of: (all: MediaAsset[]) => number) => (assets ? ` ${of(assets)}` : "");
  const uses = [
    { value: "all" as const, label: `All${count((all) => all.length)}` },
    { value: "used" as const, label: `Used${count((all) => all.length - unused.length)}` },
    { value: "unused" as const, label: `Not used${count(() => unused.length)}` },
  ];
  usePageList(
    assets && {
      id: "images",
      label: "images",
      filters: [
        { id: "search", label: "Find an image", value: query, cleared: "", set: setQuery },
        { id: "used", label: "Show", value: filter, cleared: "all", choices: uses, set: (value) => setFilter(value as ImageFilter) },
        { id: "sort", label: "Sort by", value: sort, cleared: "newest", choices: choicesOf(IMAGE_SORTS), set: (value) => setSort(value as ImageSort) },
      ],
      rows: found.slice(0, shown).map((asset) => ({ id: asset.url, title: asset.original_name })),
      total: found.length,
    },
  );

  const upload = async (files: FileList) => {
    setBusy(true);
    try {
      for (const picture of files) {
        const problem = imageFileProblem(picture);
        if (problem) {
          showToast({ tone: "error", text: "Not uploaded", detail: problem });
          continue;
        }
        setPicked(await uploadImage(picture, () => {}));
      }
    } catch (error) {
      showToast({ tone: "error", text: "Not uploaded", detail: failureReason(error, "Try again.") });
    } finally {
      await load();
      setBusy(false);
    }
  };

  const discard = async (images: MediaAsset[]) => {
    setBusy(true);
    const entries: (string | null)[] = [];
    try {
      for (const image of images) entries.push(await deleteMedia(image.url));
    } catch (error) {
      showToast({ tone: "error", text: "Not all of them moved", detail: failureReason(error, "Try again.") });
    }
    if (entries.length > 0) showTrashedToast(images.length === 1 ? `“${images[0].original_name}”` : `${entries.length} images`, entries, () => void load());
    await load();
    setBusy(false);
  };

  const cleanUp = unused.length > 0 && (
    <button type="button" className="k-btn xs" disabled={busy} onClick={() => void discard(unused)}>
      Move {unused.length} {phone && "unused "}to the Trash
    </button>
  );
  return (
    <div className="ly-page">
      <div className="ly-head">
        <div className="ly-ttl">
          <div className="ly-crumb">
            <Link href="/admin">Library</Link>
            <i>/</i>
            <span>Images</span>
          </div>
          <h1 className="ly-h1">
            Every <em className="rgb">image.</em>
          </h1>
        </div>
      </div>
      <div className="ad-31">
        <section className="ly-pn" aria-label="Images">
          <h5 className="ly-pnh">
            <span>Images</span>
            <span>{assets && formatBytes(totalBytes(assets))}</span>
          </h5>
          {assets === null && loadError ? (
            <LoadError title="The images could not be loaded" reason={loadError} onRetry={() => void load()} />
          ) : (
            <>
              <div className="ad-bar">
                <label className="k-srch">
                  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                    <circle cx="7" cy="7" r="4.5" />
                    <path d="M10.5 10.5 14 14" />
                  </svg>
                  <Typeahead listsMatches value={query} onChange={setQuery} items={names} placeholder="Find an image…" aria-label="Find an image" />
                </label>
                <Segmented
                  label="Show"
                  value={filter}
                  options={uses}
                  onChange={setFilter}
                />
                <Select ariaLabel="Sort by" value={sort} onChange={(key) => setSort(key as ImageSort)} options={Object.entries(IMAGE_SORTS).map(([value, label]) => ({ value, label }))} />
                <button type="button" className="k-btn xs" disabled={busy} onClick={() => file.current?.click()}>
                  Upload
                </button>
                <input
                  ref={file}
                  type="file"
                  hidden
                  multiple
                  accept={IMAGE_ACCEPT}
                  onChange={(event) => {
                    if (event.target.files?.length) void upload(event.target.files);
                    event.target.value = "";
                  }}
                />
              </div>
              {assets === null ? (
                <RowsWaiting of="the images" height={96} />
              ) : assets.length === 0 ? (
                <EmptyState title="No images yet" query="images" text="Pictures you upload here or in the editor are kept in this library." />
              ) : (
                <div className="ad-med">
                  {found.slice(0, shown).map((asset) => (
                    <button key={asset.url} {...changed(asset.url)} type="button" className={`ad-im${asset === open ? " on" : ""}`} aria-pressed={asset === open} onClick={() => setPicked(asset.url)}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={thumbnail(asset.url)} alt="" loading="lazy" />
                      <b>{asset.original_name}</b>
                      <small className={asset.unused ? "u" : undefined}>
                        {formatBytes(asset.byte_size)} · {placesInWords(asset)}
                      </small>
                    </button>
                  ))}
                </div>
              )}
              {assets !== null && assets.length > 0 && found.length === 0 && <p className="k-help">No image matches.</p>}
              {found.length > shown && (
                <button type="button" className="k-btn xs ad-more" onClick={() => setShown(shown + PAGE_SIZE)}>
                  Show {Math.min(PAGE_SIZE, found.length - shown)} more
                </button>
              )}
              {cleanUp && !phone && (
                <div className="ad-sum">
                  <span>
                    {unused.length} image{unused.length === 1 ? " is" : "s are"} not used anywhere, {formatBytes(totalBytes(unused))}
                  </span>
                  {cleanUp}
                </div>
              )}
              {cleanUp && phone && <div className="ad-foot">{cleanUp}</div>}
            </>
          )}
        </section>
        {phone ? (
          <Sheet open={open !== undefined} onClose={() => setPicked(null)} title={open?.original_name ?? ""}>
            {open && <ImageDetails asset={open} busy={busy} onDiscard={() => void discard([open])} />}
          </Sheet>
        ) : (
          open && (
            <section className="ly-pn" aria-label={open.original_name}>
              <h5 className="ly-pnh ad-name">
                <span>{open.original_name}</span>
              </h5>
              <ImageDetails key={open.url} asset={open} busy={busy} onDiscard={() => void discard([open])} />
            </section>
          )
        )}
      </div>
    </div>
  );
}

function ImageDetails({ asset, busy, onDiscard }: { asset: MediaAsset; busy: boolean; onDiscard: () => void }) {
  const [uses, setUses] = useState<ImageUse[] | "unread" | null>(null);
  useEffect(() => {
    let current = true;
    listImageUses(asset.url).then((found) => current && setUses(found), () => current && setUses("unread"));
    return () => {
      current = false;
    };
  }, [asset.url]);

  const copy = () => copyWithToast(asset.url, "Address copied", asset.url);
  const size = imageDimensions(asset.url);
  return (
    <div className="ad-detail">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={asset.url} alt="" />
      <h6 className="k-lab">{Array.isArray(uses) && uses.length > 0 ? `Used in ${plural(uses.length, "place")}` : "Used in"}</h6>
      {uses === null ? (
        <RowsWaiting of="where it is used" count={2} height={14} />
      ) : uses === "unread" ? (
        <ErrorNote>Where it is used could not be read.</ErrorNote>
      ) : uses.length === 0 ? (
        <p className="k-help">Nowhere, not even in an older version.</p>
      ) : (
        <div style={USE_COLUMNS}>
          {uses.map((use, i) => (
            <div key={i} className="ad-row">
              <span>
                <b>{use.title}</b>
                <small>{use.at}</small>
              </span>
              {use.slug && (
                <Link className="k-btn xs" href={placeHref(use.slug, asset.url)} aria-label={`Open ${use.title}, ${use.at}`}>
                  Open
                </Link>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="ly-kv">
        <div>
          <span>Size</span>
          <b>{[size, formatBytes(asset.byte_size)].filter(Boolean).join(", ")}</b>
        </div>
        <div>
          <span>Added</span>
          <b>{formatDay(asset.created_at, { year: "auto", local: true })}</b>
        </div>
      </div>
      <div className="ad-bar">
        <button type="button" className="k-btn xs" onClick={() => void copy()}>
          Copy address
        </button>
        <a className="k-btn xs" href={asset.url} download={asset.original_name}>
          Download
        </a>
        {asset.unused && (
          <button type="button" className="k-btn xs bad" disabled={busy} onClick={onDiscard}>
            Move to the Trash
          </button>
        )}
      </div>
      <div className="ad-bar">
        <AskAssistant
          thing={{ id: `image:${asset.url}`, label: asset.original_name, text: `The owner asks about the image ${asset.original_name} (${asset.url})${Array.isArray(uses) ? `, used in: ${uses.length ? uses.map((use) => `${use.title}${use.slug ? ` (slug: ${use.slug})` : ""}, ${use.at}`).join("; ") : "nothing"}` : ""}.`, outside: false }}
          draft={`Does “${asset.original_name}” have good alt text everywhere it is used?`}
        />
      </div>
    </div>
  );
}
