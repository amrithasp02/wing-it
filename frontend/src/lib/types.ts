export type ResultStatus = "confident" | "uncertain" | "no_bird" | "low_detail";

export interface Candidate {
  scientific_name: string;
  common_name: string;
  genus: string;
  family: string;
  order: string;
  rank: "species" | "genus";
  score: number; // softmax share among bird labels, 0-1
}

export interface QualityIssue {
  code: "small" | "blurry" | "dark" | "bright";
  message: string;
}

export interface PhotoQuality {
  width: number;
  height: number;
  sharpness: number;
  brightness: number;
  issues: QualityIssue[];
  ok: boolean;
}

export interface IdentifyResult {
  status: ResultStatus;
  bird_score: number;
  candidates: Candidate[];
  genus_hint: { genus: string; score: number; examples: string[] } | null;
  looks_like: string | null;
  n_photos: number;
  model: string;
  quality: PhotoQuality[];
  elapsed_ms: number;
}

export interface ExplainResult {
  scientific_name: string;
  grid: number[][];
  cells: number;
  base_score: number;
  elapsed_ms: number;
}

/** A photo the user picked, resized on-device. */
export interface Photo {
  id: string;
  dataUrl: string; // JPEG data URL used for display + storage
  blob: Blob; // same image, sent to the backend
}

export interface SpeciesRef {
  scientific_name: string;
  common_name: string;
}

/** How the saved name came about; shown on every sighting for transparency. */
export type IdSource = "ai_confirmed" | "user_selected" | "unidentified" | "pending";

export interface Sighting {
  id: string;
  createdAt: number;
  date: string; // yyyy-mm-dd
  place: string;
  note: string;
  photos: string[]; // data URLs, first is the cover
  species: SpeciesRef | null;
  source: IdSource;
  aiSuggestions: Candidate[]; // snapshot of what the model said, for revisiting
  aiStatus: ResultStatus | null;
  favorite: boolean;
  quiz?: { guess: string | null; matchedTop: boolean; confidence?: Confidence };
}

/** Quick mode = the original fast flow. Learning mode adds guess-first and progress tracking. */
export type AppMode = "quick" | "learning";

/** How sure the user said they were about a quiz guess (Learning mode). */
export type Confidence = "guessing" | "fairly_sure" | "certain";

export const CONFIDENCE_LABEL: Record<Confidence, string> = {
  guessing: "Just guessing",
  fairly_sure: "Fairly sure",
  certain: "Certain",
};

/** The identification currently in progress. */
export interface IdSession {
  photos: Photo[];
  learnMode: boolean;
  result: IdentifyResult | null;
  quizGuess?: string | null; // scientific name, null = "not sure"
  quizConfidence?: Confidence;
  editingId?: string; // set when (re)identifying an existing sighting
}
