/** Photos de profil : recadrage et compression sur le téléphone, avant l'envoi. */

/** Vignette affichée dans les listes, enregistrée avec le profil. */
export const THUMB_SIZE = 160;
/** Photo agrandie, enregistrée à part et chargée seulement quand on l'ouvre. */
export const FULL_SIZE = 640;

export interface Crop { zoom: number; x: number; y: number; }

/** Échelle d'affichage : au zoom 1, le plus petit côté de l'image remplit exactement le cadre. */
export const cropScale = (w: number, h: number, view: number, zoom: number) => (view / Math.min(w, h)) * zoom;

/** Garde l'image sur tout le cadre : jamais de bord vide. x et y sont le décalage du centre, en pixels du cadre. */
export function clampCrop(w: number, h: number, view: number, c: Crop): Crop {
  const zoom = Math.min(4, Math.max(1, c.zoom));
  const s = cropScale(w, h, view, zoom);
  const mx = Math.max(0, (w * s - view) / 2), my = Math.max(0, (h * s - view) / 2);
  return { zoom, x: Math.min(mx, Math.max(-mx, c.x)), y: Math.min(my, Math.max(-my, c.y)) };
}

/** Le carré de l'image d'origine visible dans le cadre. */
export function cropRect(w: number, h: number, view: number, c: Crop) {
  const s = cropScale(w, h, view, c.zoom);
  return { sx: w / 2 - (view / 2 + c.x) / s, sy: h / 2 - (view / 2 + c.y) / s, size: view / s };
}

export async function loadImage(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally { URL.revokeObjectURL(url); }
}

function square(size: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const cv = document.createElement("canvas"); cv.width = cv.height = size;
  const ctx = cv.getContext("2d")!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, size, size);
  ctx.imageSmoothingQuality = "high";
  draw(ctx);
  return cv;
}

/** Les deux tailles enregistrées, en JPEG. */
export function renderPhoto(img: HTMLImageElement, view: number, crop: Crop): { thumb: string; full: string } {
  const r = cropRect(img.naturalWidth, img.naturalHeight, view, crop);
  const full = square(FULL_SIZE, ctx => ctx.drawImage(img, r.sx, r.sy, r.size, r.size, 0, 0, FULL_SIZE, FULL_SIZE));
  const thumb = square(THUMB_SIZE, ctx => ctx.drawImage(full, 0, 0, THUMB_SIZE, THUMB_SIZE));
  return { thumb: thumb.toDataURL("image/jpeg", .8), full: full.toDataURL("image/jpeg", .82) };
}
