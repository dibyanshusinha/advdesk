/**
 * Turn a picked photo or video into uploads the model can read. Photos are
 * resized to JPEG; a video becomes a few still frames spread across its length,
 * because chat models read images, not video.
 */
const MAX_EDGE = 1568;
const VIDEO_FRAMES = 4;

const toBase64 = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

async function encode(source, width, height) {
  const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.85),
  );
  if (!blob) throw new Error("Could not read that file.");
  return { mediaType: "image/jpeg", data: await toBase64(blob) };
}

async function photo(file) {
  const bitmap = await createImageBitmap(file);
  try {
    return {
      ...(await encode(bitmap, bitmap.width, bitmap.height)),
      kind: "photo",
      name: file.name.slice(0, 200),
    };
  } finally {
    bitmap.close();
  }
}

async function videoFrames(file) {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.preload = "auto";
  video.playsInline = true;
  const once = (event) =>
    new Promise((resolve, reject) => {
      video.addEventListener(event, resolve, { once: true });
      video.addEventListener(
        "error",
        () => reject(new Error("Could not read that video.")),
        { once: true },
      );
    });
  try {
    const loaded = once("loadeddata");
    video.src = url;
    await loaded;
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    const frames = [];
    for (let i = 0; i < VIDEO_FRAMES; i++) {
      const seeked = once("seeked");
      video.currentTime = (duration * (i + 0.5)) / VIDEO_FRAMES;
      await seeked;
      frames.push({
        ...(await encode(video, video.videoWidth, video.videoHeight)),
        kind: "video-frame",
        name: `${file.name.slice(0, 180)} (frame ${i + 1})`,
      });
    }
    return frames;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Uploads for one picked file: one photo, or several frames from a video. */
export async function prepareFile(file) {
  if (file.type.startsWith("image/")) return [await photo(file)];
  if (file.type.startsWith("video/")) return videoFrames(file);
  throw new Error("Only photos and videos can be attached.");
}
