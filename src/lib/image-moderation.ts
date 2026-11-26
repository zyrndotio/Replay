import type { NSFWJS } from "nsfwjs";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
]);

let modelPromise: Promise<NSFWJS> | null = null;

async function loadModel() {
  if (!modelPromise) {
    modelPromise = (async () => {
      const tf = await import("@tensorflow/tfjs");
      const nsfwjs = await import("nsfwjs");
      tf.enableProdMode();
      await tf.ready();
      return nsfwjs.load("MobileNetV2");
    })();
  }
  return modelPromise;
}

function loadImage(file: File) {
  return new Promise<{ image: HTMLImageElement; url: string }>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => resolve({ image, url });
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Replay could not read this photo. Try a different image."));
    };
    image.src = url;
  });
}

export async function checkImageSafety(
  file: File
): Promise<{ safe: true } | { safe: false; message: string }> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return {
      safe: false,
      message: `${file.name} is not a supported photo type. Use JPEG, PNG, WebP, AVIF, or GIF.`,
    };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return {
      safe: false,
      message: `${file.name} is larger than the 10 MB photo limit.`,
    };
  }

  const { image, url } = await loadImage(file);
  try {
    const model = await loadModel();
    const predictions = await model.classify(image);
    const probability = (className: string) =>
      predictions.find((prediction) => prediction.className === className)?.probability ?? 0;
    if (
      probability("Porn") >= 0.65 ||
      probability("Hentai") >= 0.65
    ) {
      return {
        safe: false,
        message: "This photo may not be suitable for Replay. Choose a different image.",
      };
    }
    return { safe: true };
  } catch {
    modelPromise = null;
    throw new Error("Replay could not check this photo safely. Please try again.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
