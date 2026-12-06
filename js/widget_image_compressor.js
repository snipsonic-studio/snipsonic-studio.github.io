// File: public/js/widget_image_compressor.js
export const ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_WIDTH = 1600;
const MAX_BASE64_CHARS = 1_500_000;

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not decode image file."));
    };
    img.src = objectUrl;
  });
}

function encodeCanvas(img, targetMaxWidth, quality, preferWebp) {
  const scale = img.naturalWidth > targetMaxWidth ? targetMaxWidth / img.naturalWidth : 1;
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");

  if (!preferWebp) {
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(img, 0, 0, width, height);

  let mimeType = preferWebp ? "image/webp" : "image/jpeg";
  let dataUrl = canvas.toDataURL(mimeType, quality);

  if (preferWebp && !dataUrl.startsWith("data:image/webp")) {
    mimeType = "image/jpeg";
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    dataUrl = canvas.toDataURL(mimeType, quality);
  }

  return { mimeType, dataUrl, base64: dataUrl.slice(dataUrl.indexOf(",") + 1) };
}

export async function compressWidgetImage(file) {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error("INVALID_TYPE");
  }
  const img = await loadImageFromFile(file);
  const preferWebp = file.type !== "image/jpeg";
  let encoded = encodeCanvas(img, MAX_WIDTH, 0.82, preferWebp);

  if (encoded.base64.length > MAX_BASE64_CHARS) {
    encoded = encodeCanvas(img, 1200, 0.72, false);
  }
  if (encoded.base64.length > MAX_BASE64_CHARS) {
    encoded = encodeCanvas(img, 960, 0.6, false);
  }

  const ext = encoded.mimeType === "image/webp" ? "webp" : "jpg";
  const baseName = (file.name || "screenshot").replace(/\.[^.]+$/, "");
  return {
    name: `${baseName}.${ext}`,
    type: encoded.mimeType,
    base64: encoded.base64,
    previewUrl: encoded.dataUrl,
    approxBytes: Math.round((encoded.base64.length * 3) / 4),
  };
}
