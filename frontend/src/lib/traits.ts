/**
 * Species traits from AVONET (served by /api/species) turned into plain
 * language for species cards. AVONET values are species-wide averages, so the
 * wording stays general ("usually", "often").
 */
import { speciesTraits } from "./api";
import type { SpeciesTraits } from "./types";

/** Familiar birds to compare size against. Masses are AVONET averages (g). */
const SIZE_REFS: { name: string; scientific: string; mass: number }[] = [
  { name: "Ruby-throated Hummingbird", scientific: "Archilochus colubris", mass: 3.1 },
  { name: "Black-capped Chickadee", scientific: "Poecile atricapillus", mass: 10.8 },
  { name: "House Sparrow", scientific: "Passer domesticus", mass: 26.5 },
  { name: "American Robin", scientific: "Turdus migratorius", mass: 78.5 },
  { name: "Rock Pigeon", scientific: "Columba livia", mass: 354 },
  { name: "American Crow", scientific: "Corvus brachyrhynchos", mass: 449 },
  { name: "Mallard", scientific: "Anas platyrhynchos", mass: 843 },
  { name: "Canada Goose", scientific: "Branta canadensis", mass: 2812 },
];

const article = (name: string) => (/^[AEIOU]/i.test(name) ? "an" : "a");
const withArticle = (name: string) => `${article(name)} ${name}`;

function grams(g: number): string {
  if (g >= 1000) return `${(g / 1000).toFixed(g >= 10000 ? 0 : 1)} kg`;
  return g >= 10 ? `${Math.round(g)} g` : `${g.toFixed(1)} g`;
}

/**
 * Size compared with familiar birds, by body mass. Mass is a fair guide for
 * songbirds, less so for long-legged or long-tailed birds, so it says "by weight".
 */
export function sizeComparison(massG: number | null, scientific?: string): string | null {
  if (!massG || massG <= 0) return null;
  const refs = SIZE_REFS.filter((r) => r.scientific.toLowerCase() !== scientific?.toLowerCase());
  const close = refs.find((r) => massG >= r.mass * 0.8 && massG <= r.mass * 1.25);
  const w = `about ${grams(massG)}`;
  if (close) return `About the weight of ${withArticle(close.name)} (${w})`;
  if (massG < refs[0].mass) return `Tiny: lighter than ${withArticle(refs[0].name)} (${w})`;
  const last = refs[refs.length - 1];
  if (massG > last.mass) return `Very large: heavier than ${withArticle(last.name)} (${w})`;
  const i = refs.findIndex((r) => r.mass > massG);
  return `Between ${withArticle(refs[i - 1].name)} and ${withArticle(refs[i].name)} in weight (${w})`;
}

const DIET: Record<string, string> = {
  Invertivore: "Mostly insects and other small invertebrates",
  Omnivore: "A mix of foods: insects, seeds, fruit, and more",
  Frugivore: "Mostly fruit",
  "Aquatic predator": "Fish and other animals caught in water",
  Granivore: "Mostly seeds",
  Nectarivore: "Mostly flower nectar",
  Vertivore: "Other animals, such as rodents, birds, or reptiles",
  "Herbivore terrestrial": "Plants: leaves, shoots, and grasses",
  "Herbivore aquatic": "Water plants",
  Scavenger: "Mostly carrion (dead animals)",
};

const LIFESTYLE: Record<string, string> = {
  Insessorial: "Usually perched in trees or shrubs",
  Terrestrial: "Usually feeds on foot: on the ground or wading",
  Aerial: "Spends much of its time in the air",
  Aquatic: "Usually on or in water",
  Generalist: "Feeds in a variety of places and ways",
};

const HABITAT: Record<string, string> = {
  Forest: "forests",
  Woodland: "open woodland",
  Shrubland: "shrubs and thickets",
  Grassland: "grasslands",
  Wetland: "wetlands",
  Marine: "the open sea",
  Coastal: "coasts",
  Riverine: "rivers and streams",
  Desert: "deserts",
  Rock: "rocky areas and cliffs",
  "Human Modified": "towns, farms, and gardens",
};

const MIGRATION: Record<number, string> = {
  1: "Mostly stays in the same area all year",
  2: "Some populations migrate, others stay put",
  3: "Migrates between breeding and wintering areas",
};

export interface TraitFacts {
  size: string | null;
  diet: string | null;
  lifestyle: string | null;
  habitat: string | null;
  migration: string | null;
}

export function describeTraits(t: SpeciesTraits, scientific?: string): TraitFacts {
  return {
    size: sizeComparison(t.mass_g, scientific),
    diet: (t.diet && DIET[t.diet]) ?? null,
    lifestyle: (t.lifestyle && LIFESTYLE[t.lifestyle]) ?? null,
    habitat: t.habitat && HABITAT[t.habitat] ? `Often in ${HABITAT[t.habitat]}` : null,
    migration: (t.migration && MIGRATION[t.migration]) ?? null,
  };
}

/* ---------------------------------------------------------------- lookup */

const cache = new Map<string, Promise<SpeciesTraits | null>>();

/** Traits for a species, or null if AVONET has none. Pass the family when known: it lets renamed genera match. */
export function getTraits(scientific: string, family?: string): Promise<SpeciesTraits | null> {
  const key = `${scientific.toLowerCase()}|${family?.toLowerCase() ?? ""}`;
  if (!cache.has(key)) {
    const p = speciesTraits(scientific, family).catch(() => {
      cache.delete(key); // offline or server error: allow a retry later
      return null;
    });
    cache.set(key, p);
  }
  return cache.get(key)!;
}
