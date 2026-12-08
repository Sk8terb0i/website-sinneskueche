const createImage = (url) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener("load", () => resolve(image));
    image.addEventListener("error", () =>
      reject(
        new Error(
          "Could not read this photo format. Please try a JPG or PNG photo.",
        ),
      ),
    );
    image.src = url;
  });

/**
 * Crops and resizes an image to max 1000x1000 JPEG (~80-150 KB).
 * Prevents iOS Safari canvas memory crashes and speeds up Firebase uploads.
 */
export async function getCroppedImg(
  imageSrc,
  pixelCrop,
  { maxSize = 1000, quality = 0.78 } = {},
) {
  const image = await createImage(imageSrc);
  const scale = Math.min(
    1,
    maxSize / Math.max(pixelCrop.width || 1, pixelCrop.height || 1),
  );
  const targetWidth = Math.max(1, Math.round(pixelCrop.width * scale));
  const targetHeight = Math.max(1, Math.round(pixelCrop.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, targetWidth, targetHeight);

  ctx.drawImage(
    image,
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height,
    0,
    0,
    targetWidth,
    targetHeight,
  );

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(
            new Error("Could not process photo. Please try taking it again."),
          );
          return;
        }
        resolve(blob);
      },
      "image/jpeg",
      quality,
    );
  });
}
