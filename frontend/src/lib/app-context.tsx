import { createContext, useContext } from "react";
import type { Candidate, IdSession, IdSource, Sighting, SpeciesRef } from "./types";

/** What a clues/compare/choose screen is looking at: an in-progress ID or a saved sighting. */
export interface Subject {
  photos: string[]; // data URLs
  candidates: Candidate[];
  sightingId?: string;
}

export type Screen =
  | { name: "home" }
  | { name: "preview" }
  | { name: "analyzing" }
  | { name: "result" }
  | { name: "quiz" }
  | { name: "clues"; subject: Subject; species: SpeciesRef }
  | { name: "compare"; subject: Subject }
  | { name: "choose"; subject: Subject }
  | { name: "save"; species: SpeciesRef | null; source: IdSource }
  | { name: "scrapbook" }
  | { name: "detail"; id: string }
  | { name: "edit"; id: string };

export type Tab = "identify" | "scrapbook";

export interface AppApi {
  tab: Tab;
  push: (s: Screen) => void;
  pop: () => void;
  replace: (s: Screen) => void;
  reset: (tab: Tab, stack: Screen[]) => void;
  session: IdSession | null;
  setSession: (s: IdSession | null | ((prev: IdSession | null) => IdSession | null)) => void;
  sightings: Sighting[];
  saveSighting: (s: Sighting) => Promise<void>;
  removeSighting: (id: string) => Promise<void>;
  toast: (msg: string) => void;
  openHelp: () => void;
  /** Called when the user settles on an identification from any screen. */
  choose: (species: SpeciesRef | null, source: IdSource, subject?: Subject) => void;
  nearby: Set<string> | null;
  enableNearby: () => Promise<void>;
}

export const AppCtx = createContext<AppApi | null>(null);

export function useApp(): AppApi {
  const ctx = useContext(AppCtx);
  if (!ctx) throw new Error("useApp outside provider");
  return ctx;
}

export function sessionSubject(session: IdSession | null): Subject {
  return {
    photos: session?.photos.map((p) => p.dataUrl) ?? [],
    candidates: session?.result?.candidates ?? [],
    sightingId: session?.editingId,
  };
}

export const displayName = (s: { common_name?: string; scientific_name: string }) => s.common_name || s.scientific_name;
