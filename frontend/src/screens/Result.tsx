import { useEffect, useMemo, useState } from "react";
import { displayName, sessionSubject, useApp } from "../lib/app-context";
import { fieldGuide } from "../lib/fieldmarks";
import { CONFIDENCE_LABEL, type Candidate, type Confidence } from "../lib/types";
import { MatchMeter, PhotoView, RefPhoto, TopBar, matchBand } from "../components/ui";

const ref = (c: Candidate) => ({ scientific_name: c.scientific_name, common_name: displayName(c) });

export function NearbyBadge({ c }: { c: Candidate }) {
  const { nearby } = useApp();
  if (!nearby) return null;
  return nearby.has(c.scientific_name.toLowerCase()) ? (
    <span className="badge">Seen near you</span>
  ) : (
    <span className="badge warn">Rarely reported nearby</span>
  );
}

function NearbyToggle() {
  const { nearby, enableNearby, toast } = useApp();
  if (nearby) return null;
  return (
    <p className="small" style={{ marginTop: 8 }}>
      Want local context?{" "}
      <button className="link" onClick={() => enableNearby().catch(() => toast("Location unavailable. Matches are unchanged."))}>
        Check which matches are seen near you
      </button>{" "}
      (uses your approximate location once; it is never saved with sightings).
    </p>
  );
}

export function Result() {
  const app = useApp();
  const { session, push, choose, reset, setSession } = app;
  const result = session?.result;
  if (!session || !result) return null;
  const subject = sessionSubject(session);
  const top = result.candidates[0];
  const photo = session.photos[0].dataUrl;

  const tryAnother = () => {
    setSession(null);
    reset("identify", [{ name: "home" }]);
  };
  const keepUnidentified = () => choose(null, "unidentified", subject);

  const quizBanner = session.quizGuess !== undefined && <QuizFeedback />;

  if (result.status === "confident") {
    const guide = fieldGuide(top.scientific_name, top.common_name);
    const others = result.candidates.slice(1).filter((c) => c.score >= 0.02);
    return (
      <div className="screen">
        <TopBar back="Photo" help />
        {quizBanner}
        <h1>{displayName(top)}</h1>
        <div className="sci">{top.scientific_name}</div>
        <p className="sub" style={{ marginTop: 6 }}>
          Likely match. Review before saving.
        </p>
        <PhotoView src={photo} alt="Your bird photo" />
        <MatchMeter score={top.score} />
        <div style={{ marginTop: 8 }}>
          <NearbyBadge c={top} />
        </div>
        {guide && (
          <p style={{ marginTop: 10 }}>
            <b>Look for:</b> {guide.marks.slice(0, 3).join("; ").toLowerCase()}.
          </p>
        )}
        <button className="btn primary" onClick={() => choose(ref(top), "ai_confirmed", subject)}>
          Save sighting
        </button>
        <button className="btn" onClick={() => push({ name: "clues", subject, species: ref(top) })}>
          Why this bird? →
        </button>
        <button className="btn" onClick={() => push({ name: "choose", subject })}>
          This doesn't look right
        </button>
        {others.length > 0 && (
          <details className="more">
            <summary>Other possibilities ({others.length})</summary>
            {others.map((c) => (
              <CandidateRow key={c.scientific_name} c={c} onClick={() => push({ name: "clues", subject, species: ref(c) })} />
            ))}
          </details>
        )}
        <NearbyToggle />
      </div>
    );
  }

  if (result.status === "uncertain") {
    const shown = result.candidates.filter((c, i) => i < 2 || c.score >= 0.1).slice(0, 3);
    return (
      <div className="screen">
        <TopBar back="Photo" help />
        {quizBanner}
        <h1>{shown.length === 2 ? "Two" : "A few"} possible matches</h1>
        <p className="sub">There isn't enough detail to be sure. Tap one to see its clues.</p>
        <PhotoView src={photo} alt="Your bird photo" className="short" />
        {result.genus_hint && (
          <div className="callout soft">
            <h2>Probably a {result.genus_hint.genus} species</h2>
            <p>The model is fairly sure about the group but not the exact species. Compare the details below.</p>
          </div>
        )}
        {shown.map((c) => (
          <CandidateRow key={c.scientific_name} c={c} onClick={() => push({ name: "clues", subject, species: ref(c) })} />
        ))}
        <div className="callout warn">
          <h2>A closer look could help</h2>
          <p>{lookAlikeTip(shown) ?? "These birds can look similar. Compare the details side by side before deciding."}</p>
        </div>
        <button className="btn primary" onClick={() => push({ name: "compare", subject })}>
          Compare the birds
        </button>
        <button className="btn" onClick={() => push({ name: "choose", subject })}>
          Choose the identification myself
        </button>
        <button className="btn ghost" onClick={keepUnidentified}>
          Keep unidentified
        </button>
        <NearbyToggle />
      </div>
    );
  }

  // no_bird / low_detail: graceful failure with a next step (UX4)
  const noBird = result.status === "no_bird";
  const issues = result.quality.flatMap((q) => q.issues);
  return (
    <div className="screen">
      <TopBar back="Photo" help />
      <h1>{noBird ? "We couldn't find a bird" : "Not enough detail"}</h1>
      <p className="sub">{noBird ? "The model doesn't see a bird it can identify." : "We can't reliably identify this bird."}</p>
      <PhotoView src={photo} alt="Your bird photo" className="short" />
      <div className="callout error">
        <h2>{noBird ? "The bird may be too small or hidden" : "The model isn't sure about any species"}</h2>
        <p>
          {noBird && result.looks_like
            ? `To the model, this photo looks more like ${result.looks_like}. `
            : "Its best guesses are all weak. "}
          {issues.length > 0 ? issues[0].message : "Try a closer or clearer photo, or keep this moment without choosing a species."}
        </p>
      </div>
      {result.genus_hint && (
        <div className="callout soft">
          <h2>One clue: probably a {result.genus_hint.genus} species</h2>
          <p>For example {result.genus_hint.examples.join(", ")}.</p>
        </div>
      )}
      <button className="btn primary" onClick={tryAnother}>
        Try another photo
      </button>
      <button className="btn" onClick={() => push({ name: "choose", subject })}>
        {noBird ? "I can see it when zoomed in" : "Show the model's best guesses anyway"}
      </button>
      <button className="btn" onClick={keepUnidentified}>
        Save unidentified sighting
      </button>
    </div>
  );
}

function lookAlikeTip(cands: Candidate[]): string | null {
  for (const c of cands) {
    const g = fieldGuide(c.scientific_name, c.common_name);
    const hit = g?.lookAlikes?.find((l) => cands.some((o) => o !== c && displayName(o).toLowerCase() === l.name.toLowerCase()));
    if (hit) return hit.tip;
  }
  return null;
}

export function CandidateRow({ c, onClick, selected, hidePct }: { c: Candidate; onClick: () => void; selected?: boolean; hidePct?: boolean }) {
  const guide = fieldGuide(c.scientific_name, c.common_name);
  return (
    <button className={`cand ${selected ? "selected" : ""}`} onClick={onClick}>
      <div className="pic">
        <RefPhoto scientific={c.scientific_name} common={c.common_name} />
      </div>
      <div className="body">
        <div className="name">{displayName(c)}</div>
        <div className="sci">{c.scientific_name}</div>
        {guide && <div className="desc">{guide.marks[0]}</div>}
        {!hidePct && (
          <div style={{ marginTop: 4 }}>
            <NearbyBadge c={c} />
          </div>
        )}
      </div>
      {!hidePct && (
        <div className="pct" title={matchBand(c.score).label}>
          {Math.round(c.score * 100)}%
        </div>
      )}
    </button>
  );
}

/* ------------------------------------------------------------- quiz mode */

export function Quiz() {
  const { session, setSession, replace, mode } = useApp();
  const result = session?.result;
  const [picked, setPicked] = useState<string | null>(null); // Learning mode: chosen, waiting for confidence
  useEffect(() => {
    if (picked) document.getElementById("confidence")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [picked]);
  const options = useMemo(() => {
    const opts = result?.candidates.slice(0, 3) ?? [];
    return [...opts].sort((a, b) => displayName(a).localeCompare(displayName(b))); // don't leak the ranking
  }, [result]);
  if (!session || !result) return null;

  const answer = (guess: string | null, confidence?: Confidence) => {
    setSession((s) => (s ? { ...s, quizGuess: guess, quizConfidence: confidence } : s));
    replace({ name: "result" });
  };
  const learning = mode === "learning";

  return (
    <div className="screen">
      <TopBar back="Photo" />
      <h1>What do you think it is?</h1>
      <p className="sub">Compare your photo with these options. You'll see the model's answer after you pick.</p>
      <PhotoView src={session.photos[0].dataUrl} alt="Your bird photo" className="short" />
      {options.map((c) => (
        <CandidateRow
          key={c.scientific_name}
          c={c}
          hidePct
          selected={learning && picked === c.scientific_name}
          onClick={() => (learning ? setPicked(c.scientific_name) : answer(c.scientific_name))}
        />
      ))}
      {learning && picked && (
        <div className="callout soft" id="confidence">
          <h2>How sure are you?</h2>
          <div className="conf">
            {(Object.keys(CONFIDENCE_LABEL) as Confidence[]).map((k) => (
              <button key={k} onClick={() => answer(picked, k)}>
                {CONFIDENCE_LABEL[k]}
              </button>
            ))}
          </div>
        </div>
      )}
      <button className="btn ghost" onClick={() => answer(null)}>
        Not sure, just show me
      </button>
    </div>
  );
}

function QuizFeedback() {
  const { session, push } = useApp();
  const result = session!.result!;
  const guess = session!.quizGuess;
  const confidence = session!.quizConfidence;
  const top = result.candidates[0];
  if (guess === null) return null;
  const picked = result.candidates.find((c) => c.scientific_name === guess);
  if (!picked) return null;
  if (picked === top) {
    return (
      <div className="callout soft" style={{ marginTop: 0 }}>
        <h2>{result.status === "confident" ? "You and the model agree." : "You picked the model's top match."}</h2>
        <p>
          {result.status === "confident"
            ? "Check the clues to see what gives it away."
            : "But the model isn't confident either. Compare the look-alikes before saving."}
        </p>
        {confidence && <p className="small" style={{ marginTop: 6 }}>You said: {CONFIDENCE_LABEL[confidence]}.</p>}
      </div>
    );
  }
  return (
    <div className="callout warn" style={{ marginTop: 0 }}>
      <h2>You picked {displayName(picked)}</h2>
      <p>The model leans toward {displayName(top)}. Either could be right, so compare them and decide.</p>
      {confidence && <p className="small" style={{ marginTop: 6 }}>You said: {CONFIDENCE_LABEL[confidence]}.</p>}
      <button className="btn" onClick={() => push({ name: "compare", subject: { ...sessionSubject(session), candidates: [top, picked] } })}>
        Compare {displayName(top)} and {displayName(picked)}
      </button>
    </div>
  );
}
