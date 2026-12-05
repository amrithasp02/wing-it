import { useState } from "react";
import { displayName, useApp } from "../lib/app-context";
import { collection, speciesKey } from "../lib/collection";
import { fieldGuide } from "../lib/fieldmarks";
import { SESSION_SIZE, dueEntries, grade, makeCard, type CardState, type Flashcard } from "../lib/review";
import type { SpeciesRef } from "../lib/types";
import { PhotoView, TopBar } from "../components/ui";

interface QueueItem {
  card: Flashcard;
  retry: boolean; // a missed card shown again at the end; not graded twice
}

function nextReviewText(s: CardState): string {
  const days = Math.round((s.due - s.last) / 864e5);
  return days <= 0 ? "You'll see it again soon." : days === 1 ? "Next review tomorrow." : `Next review in ${days} days.`;
}

/** How to tell the answer from the bird the user picked, if the field guide says. */
function lookAlikeTip(answer: SpeciesRef, picked: SpeciesRef): string | null {
  const a = fieldGuide(answer.scientific_name, answer.common_name);
  const p = fieldGuide(picked.scientific_name, picked.common_name);
  const pName = displayName(picked).toLowerCase();
  const aName = displayName(answer).toLowerCase();
  return a?.lookAlikes?.find((l) => l.name.toLowerCase() === pName)?.tip ?? p?.lookAlikes?.find((l) => l.name.toLowerCase() === aName)?.tip ?? null;
}

/**
 * Flashcard session: up to SESSION_SIZE species that are due (or any species
 * when practicing). Missed birds come back once at the end of the session.
 * Practice rounds don't change the schedule, so cramming can't skip reviews.
 */
export function Review({ practice = false }: { practice?: boolean }) {
  const { sightings, pop } = useApp();
  const [all] = useState(() => collection(sightings));
  const [queue, setQueue] = useState<QueueItem[]>(() => {
    const pool = practice ? [...all].sort(() => Math.random() - 0.5) : dueEntries(all);
    return pool.slice(0, SESSION_SIZE).map((e) => ({ card: makeCard(e, all), retry: false }));
  });
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<SpeciesRef | "unknown" | null>(null);
  const [scheduled, setScheduled] = useState<CardState | null>(null);
  const [results, setResults] = useState<{ name: string; correct: boolean }[]>([]);

  if (queue.length === 0) {
    return (
      <div className="screen">
        <TopBar back="Scrapbook" />
        <h1>Nothing to review</h1>
        <p className="sub">Save an identified bird to your scrapbook and it will show up here.</p>
        <button className="btn primary" onClick={pop}>
          Back to scrapbook
        </button>
      </div>
    );
  }

  if (i >= queue.length) {
    const right = results.filter((r) => r.correct).length;
    const missed = results.filter((r) => !r.correct).map((r) => r.name);
    return (
      <div className="screen">
        <TopBar back="Scrapbook" />
        <h1>Review done</h1>
        <p className="sub">
          {right} of {results.length} right on the first try.
        </p>
        {missed.length > 0 ? (
          <div className="callout warn">
            <h2>Coming back soon</h2>
            <p>
              {missed.join(", ")}.{" "}
              {practice
                ? "Practice rounds don't change your review schedule."
                : "Missed birds come back in a few hours and stay at the start of your schedule until you get them right."}
            </p>
          </div>
        ) : (
          <div className="callout soft">
            <h2>A perfect round</h2>
            <p>
              {practice
                ? "Practice rounds don't change your review schedule."
                : "Each bird moves further out in your schedule, so you'll see it less often as you learn it."}
            </p>
          </div>
        )}
        <button className="btn primary" onClick={pop}>
          Back to scrapbook
        </button>
      </div>
    );
  }

  const { card, retry } = queue[i];
  const answer = card.options.find((o) => speciesKey(o) === card.entry.key)!;
  const answered = picked !== null;
  const correct = picked !== null && picked !== "unknown" && speciesKey(picked) === card.entry.key;
  const guide = fieldGuide(answer.scientific_name, answer.common_name);
  const tip = picked && picked !== "unknown" && !correct ? lookAlikeTip(answer, picked) : null;

  const choose = (o: SpeciesRef | "unknown") => {
    if (answered) return;
    setPicked(o);
    const ok = o !== "unknown" && speciesKey(o) === card.entry.key;
    if (!retry) {
      setScheduled(practice ? null : grade(card.entry.key, ok));
      setResults((r) => [...r, { name: displayName(answer), correct: ok }]);
      if (!ok) setQueue((q) => [...q, { card: makeCard(card.entry, all), retry: true }]);
    } else {
      setScheduled(null);
    }
  };
  const next = () => {
    setPicked(null);
    setScheduled(null);
    setI(i + 1);
  };

  return (
    <div className="screen">
      <TopBar back="Scrapbook" />
      <div className="review-progress" aria-label={`Card ${i + 1} of ${queue.length}`}>
        <div style={{ width: `${(i / queue.length) * 100}%` }} />
      </div>
      <p className="small" style={{ margin: "6px 0 0" }}>
        Card {i + 1} of {queue.length}
        {retry && " · one more try"}
        {practice && " · practice"}
      </p>
      <h1 style={{ marginTop: 6 }}>What bird is this?</h1>
      <PhotoView key={`${i}`} src={card.photo} alt="One of your bird photos" />

      <div className="options">
        {card.options.map((o) => {
          const isAnswer = speciesKey(o) === card.entry.key;
          const isPicked = picked !== null && picked !== "unknown" && speciesKey(picked) === speciesKey(o);
          const cls = answered ? (isAnswer ? "correct" : isPicked ? "wrong" : "dim") : "";
          return (
            <button key={o.scientific_name} className={`opt ${cls}`} onClick={() => choose(o)} disabled={answered && !isAnswer && !isPicked}>
              {displayName(o)}
            </button>
          );
        })}
      </div>

      {!answered && (
        <button className="btn ghost" onClick={() => choose("unknown")}>
          I don't know
        </button>
      )}

      {answered && (
        <>
          <div className={`callout ${correct ? "soft" : "warn"}`}>
            <h2>
              {correct
                ? `Yes, it's ${/^[AEIOU]/i.test(displayName(answer)) ? "an" : "a"} ${displayName(answer)}!`
                : picked === "unknown"
                  ? `It's ${/^[AEIOU]/i.test(displayName(answer)) ? "an" : "a"} ${displayName(answer)}`
                  : `It's ${/^[AEIOU]/i.test(displayName(answer)) ? "an" : "a"} ${displayName(answer)}, not ${displayName(picked as SpeciesRef)}`}
            </h2>
            {tip && <p>{tip}</p>}
            {guide && (
              <p style={{ marginTop: tip ? 6 : 0 }}>
                <b>Look for:</b> {guide.marks.join("; ").toLowerCase()}.
              </p>
            )}
            {scheduled && (
              <p className="small" style={{ marginTop: 6 }}>
                {correct ? nextReviewText(scheduled) : "It'll come back at the end of this round, and again in a few hours."}
              </p>
            )}
          </div>
          <button className="btn primary" onClick={next}>
            {i + 1 < queue.length ? "Next" : "Finish"}
          </button>
        </>
      )}
    </div>
  );
}
