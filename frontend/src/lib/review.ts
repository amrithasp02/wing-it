/**
 * Flashcard review with spaced repetition (Leitner boxes), one card per
 * species in the user's collection. Each card shows one of the user's own
 * photos and asks for the name. Graded against the identification the user
 * saved, so it measures what they remember, not agreement with the model.
 *
 * State lives in localStorage on this device, like the scrapbook.
 */
import { displayName } from "./app-context";
import { speciesKey, type SpeciesEntry } from "./collection";
import { guidedSpecies } from "./fieldmarks";
import type { SpeciesRef } from "./types";

const KEY = "wingit.review";
const DAY = 864e5;
/** A missed bird is retried at the end of the round, then due again after this long. */
const MISS_DELAY = 4 * 36e5;
/** Days until the next review after a correct answer moves a card into box 1..5. */
const INTERVAL_DAYS = [0, 1, 3, 7, 14, 30];
export const MAX_BOX = INTERVAL_DAYS.length - 1;
export const SESSION_SIZE = 10;

export interface CardState {
  box: number; // 0 = new or just missed, MAX_BOX = mastered
  due: number; // epoch ms
  reviews: number;
  correct: number;
  last: number;
}
export type ReviewState = Record<string, CardState>;

export function loadReview(): ReviewState {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as ReviewState;
  } catch {
    return {};
  }
}

function saveReview(state: ReviewState) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

/** Record one answer and schedule the next review. Returns the new state for that species. */
export function grade(key: string, correct: boolean, now = Date.now()): CardState {
  const state = loadReview();
  const prev = state[key] ?? { box: 0, due: now, reviews: 0, correct: 0, last: 0 };
  const box = correct ? Math.min(prev.box + 1, MAX_BOX) : 0;
  const next: CardState = {
    box,
    due: now + (correct ? INTERVAL_DAYS[box] * DAY : MISS_DELAY),
    reviews: prev.reviews + 1,
    correct: prev.correct + (correct ? 1 : 0),
    last: now,
  };
  state[key] = next;
  saveReview(state);
  return next;
}

export type Mastery = "new" | "learning" | "familiar" | "mastered";

export function mastery(s: CardState | undefined): Mastery {
  if (!s || s.reviews === 0) return "new";
  if (s.box >= MAX_BOX) return "mastered";
  if (s.box >= 3) return "familiar";
  return "learning";
}

export const MASTERY_LABEL: Record<Mastery, string> = {
  new: "New",
  learning: "Learning",
  familiar: "Familiar",
  mastered: "Mastered",
};

export function isDue(s: CardState | undefined, now = Date.now()): boolean {
  return !s || s.due <= now;
}

/** Species due for review: overdue cards first (oldest due first), then new ones in discovery order. */
export function dueEntries(entries: SpeciesEntry[], state = loadReview(), now = Date.now()): SpeciesEntry[] {
  const due = entries.filter((e) => isDue(state[e.key], now));
  const seen = due.filter((e) => state[e.key]).sort((a, b) => state[a.key].due - state[b.key].due);
  const fresh = due.filter((e) => !state[e.key]);
  return [...seen, ...fresh];
}

/* ------------------------------------------------------------------ cards */

export interface Flashcard {
  entry: SpeciesEntry;
  photo: string;
  options: SpeciesRef[]; // shuffled, includes the answer
}

function shuffle<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Wrong options, hardest first: the model's runner-up suggestions for this
 * bird's sightings (real look-alikes), then other species in the collection,
 * then common birds with field marks.
 */
function distractors(entry: SpeciesEntry, all: SpeciesEntry[], n: number): SpeciesRef[] {
  const out = new Map<string, SpeciesRef>();
  const add = (s: { scientific_name: string; common_name: string }) => {
    const k = speciesKey(s);
    if (k !== entry.key && !out.has(k) && out.size < n) out.set(k, { scientific_name: s.scientific_name, common_name: displayName(s) });
  };
  const lookAlikes = entry.sightings
    .flatMap((s) => s.aiSuggestions)
    .filter((c) => c.rank === "species" && c.common_name)
    .sort((a, b) => b.score - a.score);
  lookAlikes.forEach(add);
  shuffle(all.map((e) => e.species)).forEach(add);
  shuffle(guidedSpecies()).forEach(add);
  return [...out.values()];
}

export function makeCard(entry: SpeciesEntry, all: SpeciesEntry[]): Flashcard {
  const photos = entry.sightings.flatMap((s) => s.photos);
  const answer = { scientific_name: entry.species.scientific_name, common_name: displayName(entry.species) };
  return {
    entry,
    photo: photos[Math.floor(Math.random() * photos.length)],
    options: shuffle([answer, ...distractors(entry, all, 3)]),
  };
}
