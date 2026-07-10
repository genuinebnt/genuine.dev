"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { uploadImage } from "../../lib/auth";
import { deleteMedia, formatBytes, listMedia, type MediaAsset } from "../../lib/admin/media";

interface Props {
  /** Called with the asset's public URL when one is chosen. */
  onPick?: (url: string) => void;
  onClose: () => void;
}

/**
 * Browse, upload and delete uploaded images. Doubles as the editor's image picker:
 * pass `onPick` to make each tile selectable.
 */
export default function MediaLibrary({ onPick, onClose }: Props) {
  const [assets, setAssets] = useState<MediaAsset[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    try {
      setAssets(await listMedia());
      setError(null);
    } catch (e) {
      setError(String(e));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function onUpload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setError(null);
    try {
      for (const file of Array.from(files)) await uploadImage(file);
      await refresh();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function onDelete(url: string) {
    setBusy(true);
    try {
      await deleteMedia(url);
      await refresh();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
      setPendingDelete(null);
    }
  }

  return (
    <div className="modal-bg" onClick={onClose}>
      <div
        className="modal media-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Media library"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <span>Media library</span>
          <button type="button" className="close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="media-toolbar">
          <button
            type="button"
            className="btn primary"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
          >
            {busy ? "working…" : "upload"}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => void onUpload(e.target.files)}
          />
          <span className="media-count">
            {assets ? `${assets.length} ${assets.length === 1 ? "image" : "images"}` : "…"}
          </span>
        </div>

        {error && <div className="media-error">{error}</div>}

        <div className="media-grid">
          {assets === null ? (
            <div className="media-empty">Loading…</div>
          ) : assets.length === 0 ? (
            <div className="media-empty">No uploads yet.</div>
          ) : (
            assets.map((asset) => (
              <figure className="media-tile" key={asset.url}>
                <button
                  type="button"
                  className="media-thumb"
                  title={onPick ? `Insert ${asset.original_name}` : asset.original_name}
                  onClick={() => onPick?.(asset.url)}
                  disabled={!onPick}
                >
                  {/* Uploads are arbitrary user files, not build-time assets. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={asset.url} alt={asset.original_name} loading="lazy" />
                </button>
                <figcaption className="media-meta">
                  <span className="media-name" title={asset.original_name}>
                    {asset.original_name}
                  </span>
                  <span className="media-size">{formatBytes(asset.byte_size)}</span>
                </figcaption>
                {pendingDelete === asset.url ? (
                  <div className="media-confirm">
                    <button type="button" className="btn danger media-confirm-btn" onClick={() => void onDelete(asset.url)}>
                      delete
                    </button>
                    <button type="button" className="btn ghost media-confirm-btn" onClick={() => setPendingDelete(null)}>
                      cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="media-rm"
                    aria-label={`Delete ${asset.original_name}`}
                    onClick={() => setPendingDelete(asset.url)}
                  >
                    ✕
                  </button>
                )}
              </figure>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
