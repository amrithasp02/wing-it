import { useMemo, useState } from "react";
import { displayName, quizDefault, useApp } from "../lib/app-context";
import { dataUrlToPhoto, uid } from "../lib/api";
import { CONFIDENCE_LABEL, type Confidence, type IdSource, type Sighting, type SpeciesRef } from "../lib/types";
import { Confirm, PhotoView, TopBar, formatDate, todayIso } from "../components/ui";
import { collection, type SpeciesEntry } from "../lib/collection";
import { MASTERY_LABEL, dueEntries, loadReview, mastery, type ReviewState } from "../lib/review";

export const SOURCE_LABEL: Record<IdSource, string> = {
  ai_confirmed: "AI suggestion, confirmed by you",
  user_selected: "Chosen by you",
  unidentified: "Unidentified",
  pending: "Waiting to be identified",
};

/* ------------------------------------------------------------------ save */

export function SaveSighting({ species, source }: { species: SpeciesRef | null; source: IdSource }) {
  const { session, saveSighting, setSession, reset, toast, sightings } = useApp();
  const existing = session?.editingId ? sightings.find((s) => s.id === session.editingId) : undefined;
  const [date, setDate] = useState(existing?.date ?? todayIso());
  const [place, setPlace] = useState(existing?.place ?? "");
  const [note, setNote] = useState(existing?.note ?? "");
  const [saving, setSaving] = useState(false);
  if (!session) return null;

  const save = async () => {
    setSaving(true);
    const s: Sighting = {
      id: existing?.id ?? uid(),
      createdAt: existing?.createdAt ?? Date.now(),
      date,
      place: place.trim(),
      note: note.trim(),
      photos: session.photos.map((p) => p.dataUrl),
      species,
      source,
      aiSuggestions: session.result?.candidates ?? [],
      aiStatus: session.result?.status ?? null,
      favorite: existing?.favorite ?? false,
      quiz:
        session.quizGuess !== undefined
          ? {
              guess: session.quizGuess,
              matchedTop: session.quizGuess === session.result?.candidates[0]?.scientific_name,
              confidence: session.quizConfidence,
            }
          : existing?.quiz,
    };
    await saveSighting(s);
    setSession(null);
    toast(existing ? "Sighting updated" : "Saved to your scrapbook");
    // A named bird goes straight to its species card, so every save teaches something.
    reset("scrapbook", [
      { name: "scrapbook" },
      { name: "detail", id: s.id },
      ...(s.species ? [{ name: "species" as const, id: s.id, fresh: true }] : []),
    ]);
  };

  return (
    <div className="screen">
      <TopBar back="Back" />
      <h1>Keep this moment</h1>
      <p className="sub">
        {species ? displayName(species) : "Unidentified bird"} · {SOURCE_LABEL[source].toLowerCase()}
      </p>
      <PhotoView src={session.photos[0].dataUrl} alt="Your bird photo" className="short" />
      <label className="field">
        <span>Date</span>
        <input className="input" type="date" value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} />
      </label>
      <label className="field">
        <span>Place (optional)</span>
        <input className="input" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="e.g. Neighborhood park" />
      </label>
      <label className="field">
        <span>Field note (optional)</span>
        <textarea className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What was it doing? What did you hear?" />
      </label>
      <div className="callout soft">
        <h2>🔒 Private to you</h2>
        <p>Sightings are stored only on this device. Locations are never added or shared automatically.</p>
      </div>
      <button className="btn primary" onClick={save} disabled={saving}>
        {existing ? "Update sighting" : "Save to my scrapbook"}
      </button>
    </div>
  );
}

/* ------------------------------------------------------------- scrapbook */

type Filter = "all" | "favorites" | "unidentified" | "pending";
type View = "sightings" | "species";
const INTRO_KEY = "wingit.scrapbookIntroSeen";
const VIEW_KEY = "wingit.scrapbookView";

export function Scrapbook() {
  const { sightings, push, saveSighting, reset } = useApp();
  const [filter, setFilter] = useState<Filter>("all");
  const [view, setViewState] = useState<View>(() => (localStorage.getItem(VIEW_KEY) === "species" ? "species" : "sightings"));
  const setView = (v: View) => {
    localStorage.setItem(VIEW_KEY, v);
    setViewState(v);
  };
  const entries = useMemo(() => collection(sightings), [sightings]);
  const review = useMemo(() => loadReview(), []); // re-read each time the scrapbook is shown
  const [intro, setIntro] = useState(localStorage.getItem(INTRO_KEY) !== "1");
  const pendingCount = sightings.filter((s) => s.source === "pending").length;

  const shown = useMemo(
    () =>
      sightings.filter((s) =>
        filter === "favorites" ? s.favorite : filter === "unidentified" ? s.source === "unidentified" : filter === "pending" ? s.source === "pending" : true,
      ),
    [sightings, filter],
  );

  const groups = useMemo(() => {
    const m = new Map<string, Sighting[]>();
    for (const s of shown) {
      const k = s.date.slice(0, 7);
      m.set(k, [...(m.get(k) ?? []), s]);
    }
    return [...m.entries()];
  }, [shown]);

  return (
    <div className="screen">
      <TopBar />
      <h1>My scrapbook</h1>

      {entries.length > 0 && <ReviewPrompt entries={entries} review={review} />}

      {sightings.length > 0 && (
        <div className="seg" role="tablist" aria-label="Scrapbook view">
          {(["sightings", "species"] as View[]).map((v) => (
            <button key={v} role="tab" aria-selected={view === v} className={view === v ? "on" : ""} onClick={() => setView(v)}>
              {v === "sightings" ? `Sightings (${sightings.length})` : `Species (${entries.length})`}
            </button>
          ))}
        </div>
      )}

      {view === "species" && sightings.length > 0 ? (
        <SpeciesView entries={entries} review={review} sightings={sightings} />
      ) : (
        <>
          {intro && (
            <div className="callout soft" style={{ marginBottom: 14 }}>
              <h2>Your private field journal</h2>
              <p>Every bird you save lands here with its photo, date, and notes. Revisit the clues later, fix an ID, or favorite the moments you love.</p>
              <button
                className="link"
                style={{ marginTop: 8 }}
                onClick={() => {
                  localStorage.setItem(INTRO_KEY, "1");
                  setIntro(false);
                }}
              >
                Got it
              </button>
            </div>
          )}

          <div className="chips">
            {(
              [
                ["all", "All"],
                ["favorites", "Favorites"],
                ["unidentified", "Unidentified"],
                ...(pendingCount ? ([["pending", `To identify (${pendingCount})`]] as const) : []),
              ] as [Filter, string][]
            ).map(([f, label]) => (
              <button key={f} className={`chip ${filter === f ? "on" : ""}`} onClick={() => setFilter(f)}>
                {label}
              </button>
            ))}
          </div>

          {shown.length === 0 && (
            <div className="empty">
              <p>{sightings.length === 0 ? "No sightings yet. Your first bird is out there." : "Nothing here yet."}</p>
              {sightings.length === 0 && (
                <button className="btn primary" onClick={() => reset("identify", [{ name: "home" }])}>
                  Identify a bird
                </button>
              )}
            </div>
          )}

          {groups.map(([month, items]) => (
            <div key={month}>
              <div className="label">
                {formatDate(month + "-01", { month: "long", year: "numeric" })} · {items.length} {items.length === 1 ? "sighting" : "sightings"}
              </div>
              <div className="grid">
                {items.map((s) => (
                  <div key={s.id} style={{ position: "relative" }}>
                    <button className="tile" style={{ width: "100%" }} onClick={() => push({ name: "detail", id: s.id })}>
                      <PhotoView src={s.photos[0]} alt="" className="square" />
                      <div className="t">{s.species ? displayName(s.species) : s.source === "pending" ? "Not identified yet" : "Unidentified"}</div>
                      <div className="m">
                        {formatDate(s.date)}
                        {s.place && ` · ${s.place}`}
                      </div>
                      <div className="m">{SOURCE_LABEL[s.source]}</div>
                    </button>
                    <button
                      className={`heart ${s.favorite ? "on" : ""}`}
                      aria-label={s.favorite ? "Remove from favorites" : "Add to favorites"}
                      onClick={() => saveSighting({ ...s, favorite: !s.favorite })}
                    >
                      {s.favorite ? "♥" : "♡"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- review */

function ReviewPrompt({ entries, review }: { entries: SpeciesEntry[]; review: ReviewState }) {
  const { push } = useApp();
  const due = dueEntries(entries, review).length;
  const nextDue = Math.min(...entries.map((e) => review[e.key]?.due ?? Infinity));
  return (
    <div className="callout soft review-prompt">
      {due > 0 ? (
        <>
          <h2>
            {due} {due === 1 ? "bird" : "birds"} to review
          </h2>
          <p>Name the birds in your own photos. The ones you miss come back sooner.</p>
          <button className="btn primary" onClick={() => push({ name: "review" })}>
            Start review
          </button>
        </>
      ) : (
        <>
          <h2>All caught up</h2>
          <p>
            Next review{" "}
            {!Number.isFinite(nextDue)
              ? "soon"
              : new Date(nextDue).toDateString() === new Date().toDateString()
                ? "later today"
                : new Date(nextDue).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
            .{" "}
            <button className="link" onClick={() => push({ name: "review", practice: true })}>
              Practice anyway
            </button>
          </p>
        </>
      )}
    </div>
  );
}

/* --------------------------------------------------------------- species */

const MASTERY_STEPS = ["learning", "familiar", "mastered"] as const;

function SpeciesView({ entries, review, sightings }: { entries: SpeciesEntry[]; review: ReviewState; sightings: Sighting[] }) {
  const { push, nearby } = useApp();
  const mastered = entries.filter((e) => mastery(review[e.key]) === "mastered").length;
  const local = nearby ? entries.filter((e) => nearby.has(e.key)).length : null;
  const quizzed = sightings.some((s) => s.species && s.quiz?.guess);

  if (entries.length === 0) {
    return (
      <div className="empty">
        <p>No identified species yet. Each new bird you identify and save gets a numbered spot here.</p>
      </div>
    );
  }
  return (
    <>
      <p className="sub" style={{ margin: "14px 0 0" }}>
        {entries.length} species found · {mastered} mastered
        {local !== null && nearby && ` · ${local} of ${nearby.size} reported near you`}
      </p>
      <div className="grid" style={{ marginTop: 12 }}>
        {entries.map((e) => {
          const m = mastery(review[e.key]);
          const level = MASTERY_STEPS.indexOf(m as (typeof MASTERY_STEPS)[number]) + 1; // 0 for "new"
          return (
            <button key={e.key} className="tile dex" onClick={() => push({ name: "species", id: e.latest.id })}>
              <PhotoView src={e.cover} alt="" className="square" />
              <span className="dex-no">#{String(e.number).padStart(3, "0")}</span>
              <div className="t">{displayName(e.species)}</div>
              <div className="m">
                Seen {e.sightings.length}× · since {formatDate(e.first.date)}
              </div>
              <div className="mastery" aria-label={`Review progress: ${MASTERY_LABEL[m]}`}>
                {MASTERY_STEPS.map((_, i) => (
                  <span key={i} className={i < level ? "on" : ""} />
                ))}
                <em>{MASTERY_LABEL[m]}</em>
              </div>
            </button>
          );
        })}
      </div>
      {quizzed && (
        <details className="more" style={{ marginTop: 16 }}>
          <summary>Your quiz-first guesses</summary>
          <ProgressPanel sightings={sightings} />
        </details>
      )}
    </>
  );
}

/* -------------------------------------------------------------- progress */

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Learning progress. There is no ground truth, so a quiz guess counts as
 * "matched" when it equals the identification the user finally saved (after
 * checking clues and comparing). The panel says so, to avoid overclaiming.
 */
function ProgressPanel({ sightings }: { sightings: Sighting[] }) {
  const named = sightings.filter((s) => s.species);
  const species = new Set(named.map((s) => s.species!.scientific_name.toLowerCase())).size;
  const quizzed = named.filter((s) => s.quiz && s.quiz.guess);
  const matched = (s: Sighting) => same(s.quiz!.guess!, s.species!.scientific_name);
  const nMatched = quizzed.filter(matched).length;

  const levels = (Object.keys(CONFIDENCE_LABEL) as Confidence[]).map((k) => {
    const items = quizzed.filter((s) => s.quiz!.confidence === k);
    const hit = items.filter(matched).length;
    return { k, n: items.length, hit, rate: items.length ? hit / items.length : 0 };
  });

  const withAi = named.filter((s) => s.aiSuggestions.length > 0);
  const keptAi = withAi.filter((s) => same(s.aiSuggestions[0].scientific_name, s.species!.scientific_name)).length;

  const certain = levels.find((l) => l.k === "certain")!;
  const guessing = levels.find((l) => l.k === "guessing")!;
  let insight = "Make a few guesses with a confidence rating to see how well your confidence matches your results.";
  if (certain.n >= 3 && certain.rate >= 0.8) insight = "When you're certain, you're usually right. Your confidence is well calibrated.";
  else if (certain.n >= 3 && certain.rate < 0.6) insight = "Your \"certain\" guesses often change after comparing. Check the field marks before deciding.";
  else if (guessing.n >= 3 && guessing.rate >= 0.7) insight = "You're doing better than you think on your \"just guessing\" picks.";
  else if (quizzed.length >= 3) insight = "Keep going: a few more rated guesses will show a clearer pattern.";

  return (
    <div className="callout soft" style={{ marginBottom: 14 }}>
      <h2>How your guesses held up</h2>
      <div className="stats">
        <div className="stat">
          <b>{species}</b>
          <span>{species === 1 ? "species" : "species"} identified</span>
        </div>
        <div className="stat">
          <b>{quizzed.length ? `${nMatched}/${quizzed.length}` : "–"}</b>
          <span>guesses matched your final ID</span>
        </div>
      </div>

      <div className="label" style={{ marginTop: 14 }}>
        Confidence check
      </div>
      {levels.map((l) => (
        <div key={l.k} className="conf-row">
          <span className="name">{CONFIDENCE_LABEL[l.k]}</span>
          <div className="track">
            <div className="fill" style={{ width: `${Math.round(l.rate * 100)}%` }} />
          </div>
          <span className="num">{l.n ? `${l.hit}/${l.n} right` : "no guesses"}</span>
        </div>
      ))}
      <p style={{ marginTop: 10, fontSize: 14 }}>{insight}</p>

      {withAi.length > 0 && (
        <p className="small" style={{ marginTop: 6 }}>
          You kept the AI's top suggestion for {keptAi} of {withAi.length} sightings and chose differently for {withAi.length - keptAi}.
        </p>
      )}
      <p className="small" style={{ marginTop: 6 }}>
        "Right" means your guess matched the identification you saved after checking the clues.
      </p>
    </div>
  );
}

/* ---------------------------------------------------------------- detail */

export function Detail({ id }: { id: string }) {
  const { sightings, push, saveSighting, removeSighting, pop, toast, setSession } = useApp();
  const s = sightings.find((x) => x.id === id);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (!s) {
    return (
      <div className="screen">
        <TopBar back="Scrapbook" />
        <p className="sub">This sighting was deleted.</p>
      </div>
    );
  }
  const subject = { photos: s.photos, candidates: s.aiSuggestions, sightingId: s.id };

  const identifyNow = async () => {
    const photos = await Promise.all(s.photos.map(dataUrlToPhoto));
    setSession({ photos, learnMode: quizDefault(), result: null, editingId: s.id });
    push({ name: "analyzing" });
  };

  return (
    <div className="screen">
      <TopBar back="Scrapbook" />
      <h1>{s.species ? displayName(s.species) : s.source === "pending" ? "Not identified yet" : "Unidentified bird"}</h1>
      {s.species && <div className="sci">{s.species.scientific_name}</div>}
      <p className="sub" style={{ marginTop: 6 }}>
        {formatDate(s.date, { month: "long", day: "numeric", year: "numeric" })}
        {s.place && ` · ${s.place}`}
      </p>
      <PhotoView src={s.photos[photoIdx] ?? s.photos[0]} alt="Your bird photo" />
      {s.photos.length > 1 && (
        <div className="thumb-row">
          {s.photos.map((p, i) => (
            <button key={i} className={`thumb ${i === photoIdx ? "active" : ""}`} onClick={() => setPhotoIdx(i)}>
              <img src={p} alt="" />
            </button>
          ))}
        </div>
      )}
      <div className="label">{SOURCE_LABEL[s.source]} · Private</div>
      {s.note ? <p style={{ margin: 0 }}>{s.note}</p> : <p className="small">No field note yet.</p>}

      {s.source === "pending" ? (
        <>
          <button className="btn primary" onClick={identifyNow}>
            Identify now
          </button>
          <button className="btn" onClick={() => push({ name: "choose", subject })}>
            I know this bird: enter it myself
          </button>
        </>
      ) : null}

      <div className="row">
        <button className="btn" onClick={() => push({ name: "edit", id: s.id })}>
          Edit notes
        </button>
        <button
          className="btn"
          onClick={() => {
            saveSighting({ ...s, favorite: !s.favorite });
            toast(s.favorite ? "Removed from favorites" : "Added to favorites");
          }}
        >
          {s.favorite ? "♥ Favorited" : "♡ Favorite"}
        </button>
      </div>
      {s.species && (
        <button className="btn primary" onClick={() => push({ name: "species", id: s.id })}>
          Species card: how to recognize it
        </button>
      )}
      {s.species && (
        <button className="btn" onClick={() => push({ name: "clues", subject, species: s.species! })}>
          Revisit identification clues
        </button>
      )}
      {s.source !== "pending" && (
        <button className="btn" onClick={() => (s.aiSuggestions.length ? push({ name: "choose", subject }) : identifyNow())}>
          {s.species ? "Change identification" : "Try identifying again"}
        </button>
      )}
      <button className="btn danger" onClick={() => setConfirmDelete(true)}>
        Delete sighting
      </button>
      {confirmDelete && (
        <Confirm
          title="Delete this sighting?"
          body="The photo and notes will be removed from this device. This can't be undone."
          confirm="Delete"
          onCancel={() => setConfirmDelete(false)}
          onConfirm={async () => {
            await removeSighting(s.id);
            toast("Sighting deleted");
            pop();
          }}
        />
      )}
    </div>
  );
}

export function EditSighting({ id }: { id: string }) {
  const { sightings, saveSighting, pop, toast } = useApp();
  const s = sightings.find((x) => x.id === id);
  const [date, setDate] = useState(s?.date ?? todayIso());
  const [place, setPlace] = useState(s?.place ?? "");
  const [note, setNote] = useState(s?.note ?? "");
  if (!s) return null;
  return (
    <div className="screen">
      <TopBar back="Sighting" />
      <h1>Edit sighting</h1>
      <p className="sub">{s.species ? displayName(s.species) : "Unidentified bird"}</p>
      <PhotoView src={s.photos[0]} alt="Your bird photo" className="short" />
      <label className="field">
        <span>Date</span>
        <input className="input" type="date" value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} />
      </label>
      <label className="field">
        <span>Place (optional)</span>
        <input className="input" value={place} onChange={(e) => setPlace(e.target.value)} />
      </label>
      <label className="field">
        <span>Field note (optional)</span>
        <textarea className="input" value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <button
        className="btn primary"
        onClick={async () => {
          await saveSighting({ ...s, date, place: place.trim(), note: note.trim() });
          toast("Sighting updated");
          pop();
        }}
      >
        Save changes
      </button>
    </div>
  );
}
