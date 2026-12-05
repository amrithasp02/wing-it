import type { ExplainResult, IdentifyResult, Photo, PhotoQuality, SpeciesTraits } from "./types";

const BASE = import.meta.env.VITE_API_BASE ?? "";

export type ApiErrorKind = "offline" | "warming_up" | "server" | "bad_input";

export class ApiError extends Error {
  constructor(public kind: ApiErrorKind, message: string) {
    super(message);
  }
}

async function post<T>(path: string, form: FormData, timeoutMs = 60000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(BASE + path, { method: "POST", body: form, signal: ctrl.signal });
  } catch {
    throw new ApiError("offline", "We couldn't reach the identifier. Check your connection.");
  } finally {
    clearTimeout(timer);
  }
  if (res.ok) return (await res.json()) as T;
  let detail: unknown = null;
  try {
    detail = (await res.json()).detail;
  } catch {
    /* non-JSON error body */
  }
  if (res.status === 503) {
    const msg = typeof detail === "object" && detail && "message" in detail ? String((detail as { message: string }).message) : "";
    throw new ApiError("warming_up", msg || "The identifier is still starting up.");
  }
  if (res.status === 502 || res.status === 504) {
    throw new ApiError("offline", "The identifier isn't responding right now.");
  }
  if (res.status >= 400 && res.status < 500) {
    throw new ApiError("bad_input", typeof detail === "string" ? detail : "That photo couldn't be used.");
  }
  throw new ApiError("server", "Something went wrong on our side.");
}

function photosForm(photos: Photo[]): FormData {
  const form = new FormData();
  photos.forEach((p, i) => form.append("photos", p.blob, `photo-${i}.jpg`));
  return form;
}

export function identify(photos: Photo[]) {
  return post<IdentifyResult>("/api/identify", photosForm(photos));
}

export function checkQuality(photos: Photo[]) {
  return post<{ photos: PhotoQuality[] }>("/api/quality", photosForm(photos), 15000);
}

export function explain(photo: Blob, scientificName: string) {
  const form = new FormData();
  form.append("photo", photo, "photo.jpg");
  form.append("scientific_name", scientificName);
  return post<ExplainResult>("/api/explain", form, 120000);
}

/** AVONET traits for a species card; null when there is no data for it. Throws when offline. */
export async function speciesTraits(scientific: string, family?: string): Promise<SpeciesTraits | null> {
  const qs = family ? `?family=${encodeURIComponent(family)}` : "";
  const res = await fetch(`${BASE}/api/species/${encodeURIComponent(scientific)}${qs}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError("server", "Couldn't load species facts.");
  return ((await res.json()) as { traits: SpeciesTraits }).traits;
}

export async function health(): Promise<{ status: string; detail: string; model: string | null; species: number | null } | null> {
  try {
    const res = await fetch(BASE + "/api/health");
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------ photo utils */

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

/** Resize on-device (keeps uploads small, strips EXIF incl. GPS) and return a Photo. */
export async function fileToPhoto(file: Blob, maxSide = 1600): Promise<Photo> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob: Blob = await new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), "image/jpeg", 0.85),
  );
  return { id: uid(), blob, dataUrl: canvas.toDataURL("image/jpeg", 0.85) };
}

export async function dataUrlToPhoto(dataUrl: string): Promise<Photo> {
  const blob = await (await fetch(dataUrl)).blob();
  return { id: uid(), blob, dataUrl };
}
