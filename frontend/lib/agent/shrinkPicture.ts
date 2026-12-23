/**
 * Makes a photo fit to send: models read about 1,600 to 2,000 pixels a side, and a phone takes twice that. Drawing it again
 * also leaves out what a camera writes into the file, such as where it was taken.
 */

/** The longest side a picture is sent with. */
const MAX_SIDE = 2_000;
/** What the server takes of one picture. */
const MAX_BYTES = 5 * 1024 * 1024;
const JPEG_QUALITY = 0.88;

/** The size `width` by `height` is drawn at: as it is when it fits, else scaled down whole. */
export function fittedSize(width: number, height: number, most = MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, most / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** `photo.heic` as the JPEG it becomes. */
export const renamed = (name: string, extension: string) => `${name.replace(/\.[a-z0-9]+$/i, "")}.${extension}`;

/** `file` ready to send, in at most `most` bytes where that can be done. Rejects when the browser cannot open it as a picture. */
export async function shrinkPicture(file: File, most = MAX_BYTES): Promise<File> {
  // Drawing a GIF again would keep only its first frame.
  if (file.type === "image/gif" && file.size <= most) return file;
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const size = fittedSize(bitmap.width, bitmap.height);
    const fits = size.width === bitmap.width && file.size <= most;
    // A screenshot stays sharp as it is; only cameras write JPEG and HEIC.
    if (fits && (file.type === "image/png" || file.type === "image/webp")) return file;
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const ink = canvas.getContext("2d");
    if (!ink) throw new Error("This browser could not make the picture smaller.");
    const encode = (type: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, JPEG_QUALITY));
    if (file.type === "image/png") {
      ink.drawImage(bitmap, 0, 0, size.width, size.height);
      const png = await encode("image/png");
      if (png && png.size <= most) return new File([png], renamed(file.name, "png"), { type: "image/png" });
    }
    // JPEG has no transparency, and what was see-through would turn black.
    ink.globalCompositeOperation = "source-over";
    ink.fillStyle = "white";
    ink.fillRect(0, 0, size.width, size.height);
    ink.drawImage(bitmap, 0, 0, size.width, size.height);
    const jpeg = await encode("image/jpeg");
    if (!jpeg) throw new Error("This browser could not make the picture smaller.");
    return new File([jpeg], renamed(file.name, "jpg"), { type: "image/jpeg" });
  } finally {
    bitmap.close();
  }
}
