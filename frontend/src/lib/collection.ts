/**
 * The species collection ("Pokédex"): saved sightings grouped by species, in
 * the order the user first found them.
 */
import type { Sighting, SpeciesRef } from "./types";

export interface SpeciesEntry {
  key: string; // lowercase scientific name
  number: number; // discovery order, 1-based
  species: SpeciesRef;
  sightings: Sighting[]; // oldest first
  first: Sighting;
  latest: Sighting;
  cover: string; // photo shown on the tile: a favorite if there is one, else the latest
}

export const speciesKey = (s: { scientific_name: string }) => s.scientific_name.trim().toLowerCase();

export function collection(sightings: Sighting[]): SpeciesEntry[] {
  const groups = new Map<string, Sighting[]>();
  for (const s of [...sightings].sort((a, b) => a.createdAt - b.createdAt)) {
    if (!s.species) continue;
    const k = speciesKey(s.species);
    groups.set(k, [...(groups.get(k) ?? []), s]);
  }
  return [...groups.entries()].map(([key, list], i) => {
    const latest = list[list.length - 1];
    const fav = [...list].reverse().find((s) => s.favorite);
    return {
      key,
      number: i + 1,
      species: latest.species!,
      sightings: list,
      first: list[0],
      latest,
      cover: (fav ?? latest).photos[0],
    };
  });
}
