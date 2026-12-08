import { MAX_FILE_BYTES, PDF_SLOTS, type FileSlot } from "./members";

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_DIMENSION = 1600;
const RESIZE_ABOVE_BYTES = 1024 * 1024;

export type PreparedFile = { blob: Blob; contentType: string; ext: string };
export type UploadError = "fileType" | "fileTooLarge" | "fileUnreadable";

/** "receipt" = a deposit receipt (images or PDF). */
export type UploadSlot = FileSlot | "receipt";
const allowsPdf = (slot: UploadSlot) => slot === "receipt" || PDF_SLOTS.includes(slot as FileSlot);

export function acceptFor(slot: UploadSlot) {
  const types = allowsPdf(slot) ? [...IMAGE_TYPES, "application/pdf"] : IMAGE_TYPES;
  return types.join(",");
}

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/**
 * How a picked photo is cropped and compressed before upload.
 * aspect = width / height of the crop frame; width x height = the output size.
 * `quality` is tried first; if the file is still bigger than `targetBytes`,
 * the quality steps down, but never below `minQuality` (ID card text must stay readable).
 */
export type CropSpec = {
  aspect: number;
  width: number;
  height: number;
  quality: number;
  minQuality: number;
  targetBytes: number;
};

/** Passport-size photo, 35 x 45 mm. */
const PHOTO: CropSpec = { aspect: 7 / 9, width: 420, height: 540, quality: 0.82, minQuality: 0.62, targetBytes: 40 * 1024 };
/** ID card, 85.6 x 54 mm. */
const ID_CARD: CropSpec = { aspect: 85.6 / 54, width: 1026, height: 648, quality: 0.85, minQuality: 0.74, targetBytes: 150 * 1024 };
/** Birth registration certificate: portrait, A4-like (1 : 1.414). */
const A4_PORTRAIT: CropSpec = { aspect: 1 / 1.414, width: 1000, height: 1414, quality: 0.8, minQuality: 0.7, targetBytes: 250 * 1024 };

/**
 * Slots that get the crop screen. Signature and passports keep the old behaviour
 * (shrink only, no crop). PDFs are never cropped.
 */
export const CROP_SPECS: Partial<Record<UploadSlot, CropSpec>> = {
  photo: PHOTO,
  nominee_photo: PHOTO,
  nid_front: ID_CARD,
  nid_back: ID_CARD,
  nominee_nid: ID_CARD,
  nominee_nid_back: ID_CARD,
  nominee_birth_certificate: A4_PORTRAIT,
};

/** Area of the source picture to keep, in the picture's own pixels (after EXIF rotation). */
export type CropArea = { x: number; y: number; width: number; height: number };

type Checked = { ok: true; kind: "pdf" | "image"; type: string } | { ok: false; error: UploadError };

/** File-type and size check shared by both upload paths. */
export function checkFile(slot: UploadSlot, file: File): Checked {
  const type = file.type.toLowerCase();
  if (type === "application/pdf") {
    if (!allowsPdf(slot)) return { ok: false, error: "fileType" };
    if (file.size > MAX_FILE_BYTES) return { ok: false, error: "fileTooLarge" };
    return { ok: true, kind: "pdf", type };
  }
  if (!IMAGE_TYPES.includes(type)) return { ok: false, error: "fileType" };
  return { ok: true, kind: "image", type };
}

/** Should this file go through the crop screen first? */
export function needsCrop(slot: UploadSlot, file: File) {
  const c = checkFile(slot, file);
  return c.ok && c.kind === "image" && !!CROP_SPECS[slot];
}

/**
 * Checks the file type and size, and shrinks large photos in the browser
 * (max 1600 px on the long side) before upload. Used for slots without a crop step.
 */
export async function prepareFile(
  slot: UploadSlot,
  file: File,
): Promise<{ ok: true; file: PreparedFile } | { ok: false; error: UploadError }> {
  const checked = checkFile(slot, file);
  if (!checked.ok) return checked;
  if (checked.kind === "pdf") return { ok: true, file: { blob: file, contentType: checked.type, ext: "pdf" } };
  const type = checked.type;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return { ok: false, error: "fileUnreadable" };
  }

  const longSide = Math.max(bitmap.width, bitmap.height);
  if (longSide <= MAX_DIMENSION && file.size <= RESIZE_ABOVE_BYTES) {
    bitmap.close();
    return { ok: true, file: { blob: file, contentType: type, ext: EXT[type] } };
  }

  const scale = Math.min(1, MAX_DIMENSION / longSide);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return { ok: false, error: "fileUnreadable" };
  }
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  // WebP keeps transparency (signatures); browsers without WebP encoding fall back to JPEG.
  const blob = await encode(canvas, 0.85);
  if (!blob) return { ok: false, error: "fileUnreadable" };
  if (blob.size > MAX_FILE_BYTES) return { ok: false, error: "fileTooLarge" };
  return { ok: true, file: { blob, contentType: blob.type, ext: EXT[blob.type] ?? "jpg" } };
}

/** Proof photos (deposit / expense receipts): one fixed target, so every proof has a similar size. */
const PROOF_MAX_SIDE = 1600;
const PROOF_TARGET_BYTES = 500 * 1024;
const PROOF_QUALITY = 0.8;
const PROOF_MIN_QUALITY = 0.62;

/**
 * Shrinks a receipt photo in the browser before upload: longest side 1600 px, JPEG, aiming under 500 KB.
 * PDFs, and pictures already inside both limits, are kept as they are.
 */
export async function prepareProof(
  file: File,
): Promise<{ ok: true; file: PreparedFile } | { ok: false; error: UploadError }> {
  const checked = checkFile("receipt", file);
  if (!checked.ok) return checked;
  if (checked.kind === "pdf") return { ok: true, file: { blob: file, contentType: checked.type, ext: "pdf" } };

  let bitmap: ImageBitmap;
  try {
    // "from-image" applies the camera's EXIF rotation
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return { ok: false, error: "fileUnreadable" };
  }

  const { width, height } = bitmap;
  const longSide = Math.max(width, height);
  if (longSide <= PROOF_MAX_SIDE && file.size <= PROOF_TARGET_BYTES) {
    bitmap.close();
    return { ok: true, file: { blob: file, contentType: checked.type, ext: EXT[checked.type] } };
  }

  let blob: Blob | null = null;
  // Lower the quality first; only a very busy picture also loses some pixels.
  for (let side = Math.min(longSide, PROOF_MAX_SIDE); ; side = Math.round(side * 0.85)) {
    const scale = side / longSide;
    const canvas = resizeStepwise(bitmap, 0, 0, width, height, Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
    if (!canvas) {
      blob = null;
      break;
    }
    for (let quality = PROOF_QUALITY; quality >= PROOF_MIN_QUALITY; quality -= 0.06) {
      blob = await toBlob(canvas, "image/jpeg", quality);
      if (!blob || blob.size <= PROOF_TARGET_BYTES) break;
    }
    if (!blob || blob.size <= PROOF_TARGET_BYTES || side <= 1000) break;
  }
  bitmap.close();
  if (!blob) return { ok: false, error: "fileUnreadable" };
  if (blob.size > MAX_FILE_BYTES) return { ok: false, error: "fileTooLarge" };
  return { ok: true, file: { blob, contentType: "image/jpeg", ext: "jpg" } };
}

/**
 * Cuts `area` out of the picture, resizes it to the slot's output size and compresses it.
 * Small source pictures are not blown up: the output is never bigger than the cropped area.
 */
export async function cropAndCompress(
  slot: UploadSlot,
  file: File,
  area: CropArea,
): Promise<{ ok: true; file: PreparedFile } | { ok: false; error: UploadError }> {
  const spec = CROP_SPECS[slot];
  const checked = checkFile(slot, file);
  if (!checked.ok) return checked;
  if (!spec || checked.kind !== "image") return prepareFile(slot, file);

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return { ok: false, error: "fileUnreadable" };
  }

  // keep the crop inside the picture
  const sx = clamp(Math.round(area.x), 0, bitmap.width - 1);
  const sy = clamp(Math.round(area.y), 0, bitmap.height - 1);
  const sw = clamp(Math.round(area.width), 1, bitmap.width - sx);
  const sh = clamp(Math.round(area.height), 1, bitmap.height - sy);

  const scale = Math.min(1, spec.width / sw, spec.height / sh);
  // Big enough source: exactly the target size (the crop already has the target's shape).
  const outW = scale < 1 ? spec.width : Math.max(1, Math.round(sw * scale));
  const outH = scale < 1 ? spec.height : Math.max(1, Math.round(sh * scale));

  const canvas = resizeStepwise(bitmap, sx, sy, sw, sh, outW, outH);
  bitmap.close();
  if (!canvas) return { ok: false, error: "fileUnreadable" };

  // Try the target quality, then step down until the size goal is met (or the floor is reached).
  let quality = spec.quality;
  let blob = await encode(canvas, quality, true);
  while (blob && blob.size > spec.targetBytes && quality - 0.06 >= spec.minQuality) {
    quality -= 0.06;
    blob = await encode(canvas, quality, true);
  }
  if (!blob) return { ok: false, error: "fileUnreadable" };
  if (blob.size > MAX_FILE_BYTES) return { ok: false, error: "fileTooLarge" };
  return { ok: true, file: { blob, contentType: blob.type, ext: EXT[blob.type] ?? "jpg" } };
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * Halves the picture step by step until it is close to the output size, then draws the final size.
 * One big jump down (e.g. 4000 px → 420 px) makes text and edges look jagged.
 */
function resizeStepwise(
  src: CanvasImageSource,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  outW: number,
  outH: number,
): HTMLCanvasElement | null {
  let source: CanvasImageSource = src;
  let x = sx;
  let y = sy;
  let w = sw;
  let h = sh;
  while (w / 2 >= outW * 1.5 && h / 2 >= outH * 1.5) {
    const step = document.createElement("canvas");
    step.width = Math.round(w / 2);
    step.height = Math.round(h / 2);
    const sctx = step.getContext("2d");
    if (!sctx) return null;
    sctx.imageSmoothingQuality = "high";
    sctx.drawImage(source, x, y, w, h, 0, 0, step.width, step.height);
    source = step;
    x = 0;
    y = 0;
    w = step.width;
    h = step.height;
  }
  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.imageSmoothingQuality = "high";
  // white behind transparent PNGs, so photos and ID cards never come out black in JPEG
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(source, x, y, w, h, 0, 0, outW, outH);
  return canvas;
}

/**
 * WebP first. Browsers that cannot encode WebP (they silently return PNG) get JPEG
 * on a white background instead. `opaque` = the canvas already has a white background.
 */
async function encode(canvas: HTMLCanvasElement, quality: number, opaque = false): Promise<Blob | null> {
  const webp = await toBlob(canvas, "image/webp", quality);
  if (webp && webp.type === "image/webp") return webp;
  let flat = canvas;
  if (!opaque) {
    flat = document.createElement("canvas");
    flat.width = canvas.width;
    flat.height = canvas.height;
    const fctx = flat.getContext("2d");
    if (!fctx) return null;
    fctx.fillStyle = "#ffffff";
    fctx.fillRect(0, 0, flat.width, flat.height);
    fctx.drawImage(canvas, 0, 0);
  }
  return toBlob(flat, "image/jpeg", quality);
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}
