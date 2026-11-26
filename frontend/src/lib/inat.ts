/**
 * iNaturalist public API (no key) for reference photos, short descriptions,
 * species search, and "seen near you" context. All calls are optional: the
 * app still works if they fail (e.g. offline in the field).
 */
const API = "https://api.inaturalist.org/v1";
const AVES = 3; // iNaturalist taxon id for birds

export interface TaxonInfo {
  id: number;
  name: string; // scientific
  commonName: string;
  photoUrl: string | null;
  photoAttribution: string | null;
  summary: string | null;
}

const cache = new Map<string, Promise<TaxonInfo | null>>();

function stripHtml(html: string): string {
  const div = document.createElement("div");
  div.innerHTML = html;
  return (div.textContent ?? "").trim();
}

function firstSentences(text: string, n = 2): string {
  const parts = text.match(/[^.!?]+[.!?]+/g);
  return parts ? parts.slice(0, n).join(" ").trim() : text;
}

async function getJson(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

/** Look up a bird by scientific name (falls back to common name). */
export function taxonInfo(scientific: string, common?: string): Promise<TaxonInfo | null> {
  const key = scientific.toLowerCase();
  if (!cache.has(key)) {
    cache.set(
      key,
      (async () => {
        try {
          const tryQuery = async (q: string) => {
            const data = await getJson(`${API}/taxa?q=${encodeURIComponent(q)}&taxon_id=${AVES}&per_page=5`);
            const results: any[] = data.results ?? [];
            return results.find((r) => r.name?.toLowerCase() === q.toLowerCase()) ?? results[0] ?? null;
          };
          let t = await tryQuery(scientific);
          if (!t && common) t = await tryQuery(common);
          if (!t) return null;
          let summary: string | null = null;
          try {
            const full = await getJson(`${API}/taxa/${t.id}`);
            const s = full.results?.[0]?.wikipedia_summary;
            if (s) summary = firstSentences(stripHtml(s));
          } catch {
            /* summary is optional */
          }
          return {
            id: t.id,
            name: t.name,
            commonName: t.preferred_common_name ?? common ?? t.name,
            photoUrl: t.default_photo?.medium_url ?? null,
            photoAttribution: t.default_photo?.attribution ?? null,
            summary,
          };
        } catch {
          cache.delete(key);
          return null;
        }
      })(),
    );
  }
  return cache.get(key)!;
}

export interface SearchHit {
  scientific_name: string;
  common_name: string;
  photoUrl: string | null;
}

export async function searchBirds(q: string): Promise<SearchHit[]> {
  if (q.trim().length < 2) return [];
  const data = await getJson(
    `${API}/taxa/autocomplete?q=${encodeURIComponent(q)}&taxon_id=${AVES}&rank=species&per_page=8`,
  );
  return (data.results ?? []).map((r: any) => ({
    scientific_name: r.name,
    common_name: r.preferred_common_name ?? r.name,
    photoUrl: r.default_photo?.square_url ?? null,
  }));
}

/* ------------------------------------------------------- seen near you */

const NEARBY_KEY = "wingit.nearby";

/**
 * Species with research-grade iNaturalist records within ~50 km. The location
 * is rounded to ~10 km before it leaves the device and is never stored with
 * sightings.
 */
export async function nearbySpecies(): Promise<Set<string>> {
  const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, { maximumAge: 3600_000, timeout: 10000 }),
  );
  const lat = pos.coords.latitude.toFixed(1);
  const lng = pos.coords.longitude.toFixed(1);
  const cacheKey = `${lat},${lng}`;
  try {
    const cached = JSON.parse(localStorage.getItem(NEARBY_KEY) ?? "null");
    if (cached && cached.key === cacheKey && Date.now() - cached.at < 7 * 864e5) return new Set(cached.names);
  } catch {
    /* ignore bad cache */
  }
  const data = await getJson(
    `${API}/observations/species_counts?lat=${lat}&lng=${lng}&radius=50&taxon_id=${AVES}&quality_grade=research&per_page=500`,
  );
  const names: string[] = (data.results ?? []).map((r: any) => String(r.taxon?.name ?? "").toLowerCase());
  localStorage.setItem(NEARBY_KEY, JSON.stringify({ key: cacheKey, at: Date.now(), names }));
  return new Set(names);
}
