/** Behind a see-through picture (a dish cut out as PNG): the site's cream, which looks natural on every page. */
const BACKDROP = "#f6f0e6";

/** Opens a picture. Some browsers refuse a file one way and read it fine the other, so both are tried. */
async function decode(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; release: () => void }> {
  try {
    const bitmap = await createImageBitmap(file);
    return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
  } catch {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch (problem) {
      URL.revokeObjectURL(url);
      throw problem;
    }
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, release: () => URL.revokeObjectURL(url) };
  }
}

/** A photo by its type, or by its name when the phone or file manager gave it no type. */
export const looksLikePhoto = (file: File) => file.type.startsWith("image/") || (!file.type && /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.name));

/**
 * Shrinks a photo in the browser to a JPEG small enough to upload comfortably on mobile data. `maxWidth` is what
 * matters on the page; a tall photo may be up to one and a half times as high, so it stays sharp at full width.
 * Returns the base64 data (no data: prefix) or throws when the file is not a picture this browser can open.
 */
export async function resizeToJpeg(file: File, maxWidth = 1600, maxBase64 = 1_000_000): Promise<string> {
  const picture = await decode(file);
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context || !picture.width || !picture.height) throw new Error("no canvas");
    let scale = Math.min(1, maxWidth / picture.width, (maxWidth * 1.5) / picture.height);
    // Detailed pictures first lose a little quality, then some size, until they fit.
    for (let attempt = 0; attempt < 6; attempt++, scale *= 0.8) {
      canvas.width = Math.max(1, Math.round(picture.width * scale));
      canvas.height = Math.max(1, Math.round(picture.height * scale));
      context.fillStyle = BACKDROP;
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.imageSmoothingQuality = "high";
      context.drawImage(picture.source, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.86, 0.76, 0.66]) {
        const data = canvas.toDataURL("image/jpeg", quality).split(",")[1];
        if (data && data.length <= maxBase64) return data;
      }
    }
    throw new Error("too large");
  } finally {
    picture.release();
  }
}
