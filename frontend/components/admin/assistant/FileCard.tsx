"use client";

import { useEffect, useState } from "react";
import { describeFile, isPicture, kindMark, readFile, type SentFile } from "../../../lib/agent/files";
import { openImageLightbox } from "../../../lib/imageLightbox";
import { Icon } from "./icons";

type Shown = { name: string; media_type: string; bytes: number };

/** One attached file: a picture shows itself, anything else its name, kind and size. `sent` is how much of it has gone up, 0 to 1. */
export function FileCard({ file, picture, sent, onRemove }: { file: Shown; /** Where the picture can be shown from, once it is known. */ picture?: string; sent?: number; onRemove?: () => void }) {
  const going = sent !== undefined && sent < 1;
  const upload = going ? <span className="up" role="progressbar" aria-label={`Uploading ${file.name}`} aria-valuenow={Math.round(sent * 100)} style={{ ["--p" as string]: sent }} /> : null;
  const remove = onRemove && (
    <button type="button" className="rm" aria-label={`Remove ${file.name}`} onClick={onRemove}>
      <Icon name="close" size={11} />
    </button>
  );
  if (isPicture({ name: file.name, type: file.media_type })) {
    return (
      <span className="cz-file pic" data-tip={onRemove ? file.name : undefined}>
        {picture && (
          <button type="button" className="open" aria-label={`Open ${file.name}`} onClick={(event) => {
            const image = event.currentTarget.querySelector("img");
            if (image) openImageLightbox([image], 0);
          }}>
            {/* A private picture the browser already holds, so there is nothing for an image optimiser to do. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={picture} alt={file.name} />
          </button>
        )}
        {upload}
        {remove}
      </span>
    );
  }
  return (
    <span className={`cz-file doc${onRemove ? " rmv" : ""}`}>
      <i aria-hidden="true">{kindMark(file.name, file.media_type)}</i>
      <span className="tx">
        <b>{file.name}</b>
        <small>{going ? `${Math.round(sent * 100)}%` : describeFile(file.name, file.media_type, file.bytes)}</small>
      </span>
      {upload}
      {remove}
    </span>
  );
}

/** A picture the server keeps, read when it is shown: only the signed-in owner may open it, so an address will not do. */
export function KeptFile({ file, onRemove }: { file: SentFile; onRemove?: () => void }) {
  const [picture, setPicture] = useState<string>();
  const shows = isPicture({ name: file.name, type: file.media_type });
  useEffect(() => {
    if (!shows) return;
    const controller = new AbortController();
    let address: string | undefined;
    void readFile(file.id, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return;
        address = URL.createObjectURL(blob);
        setPicture(address);
      })
      .catch(() => undefined);
    return () => {
      controller.abort();
      if (address) URL.revokeObjectURL(address);
    };
  }, [file.id, shows]);
  return <FileCard file={file} picture={picture} onRemove={onRemove} />;
}

/** The files and posts that went with a question, above its words. */
export function SentWith({ files, posts }: { files?: SentFile[]; posts?: string[] }) {
  if (!files?.length && !posts?.length) return null;
  return (
    <div className="cz-sent">
      {files?.map((file) => <KeptFile key={file.id} file={file} />)}
      {posts?.map((slug) => (
        <span className="chip" key={slug}>
          @{slug}
        </span>
      ))}
    </div>
  );
}
