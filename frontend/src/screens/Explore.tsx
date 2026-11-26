import { useEffect, useState } from "react";
import { displayName, useApp, type Subject } from "../lib/app-context";
import { ApiError, dataUrlToPhoto, explain } from "../lib/api";
import { fieldGuide } from "../lib/fieldmarks";
import { searchBirds, type SearchHit } from "../lib/inat";
import type { Candidate, ExplainResult, SpeciesRef } from "../lib/types";
import { MatchMeter, PhotoView, RefPhoto, TopBar, useTaxon } from "../components/ui";
import { CandidateRow, NearbyBadge } from "./Result";

const toRef = (c: { scientific_name: string; common_name: string }): SpeciesRef => ({
  scientific_name: c.scientific_name,
  common_name: c.common_name || c.scientific_name,
});

/* ----------------------------------------------------------------- clues */

export function Clues({ subject, species }: { subject: Subject; species: SpeciesRef }) {
  const { push, choose, session } = useApp();
  const cand = subject.candidates.find((c) => c.scientific_name === species.scientific_name);
  const guide = fieldGuide(species.scientific_name, species.common_name);
  const info = useTaxon(species.scientific_name, species.common_name);
  const [heat, setHeat] = useState<ExplainResult | null>(null);
  const [heatState, setHeatState] = useState<"idle" | "loading" | "error">("idle");
  const [heatErr, setHeatErr] = useState("");
  const [checked, setChecked] = useState<Record<number, boolean>>({});

  const isTop = subject.candidates[0]?.scientific_name === species.scientific_name;
  const aiConfident = session?.result?.status === "confident";

  const runExplain = async () => {
    setHeatState("loading");
    try {
      const p = await dataUrlToPhoto(subject.photos[0]);
      setHeat(await explain(p.blob, species.scientific_name));
      setHeatState("idle");
    } catch (e) {
      setHeatErr(e instanceof ApiError ? e.message : "Couldn't compute this right now.");
      setHeatState("error");
    }
  };

  return (
    <div className="screen">
      <TopBar back="Back" help />
      <h1>The clues in your photo</h1>
      <p className="sub">
        {displayName(species)} · <i>{species.scientific_name}</i>
      </p>
      <PhotoView src={subject.photos[0]} alt="Your bird photo" heat={heat} />
      {heat ? (
        <>
          <div className="heat-legend">
            <span>Less</span>
            <div className="bar" />
            <span>More influence</span>
          </div>
          <p className="small">
            Highlighted areas are where covering up the photo lowered the model's match for {displayName(species)} the most. It shows what the
            model relied on. If the highlight isn't on the bird, be extra skeptical of the suggestion.
          </p>
          <button className="link" onClick={() => setHeat(null)}>
            Hide highlight
          </button>
        </>
      ) : (
        <button className="btn" onClick={runExplain} disabled={heatState === "loading"}>
          {heatState === "loading" ? (
            <>
              <span className="spinner" /> Checking which parts mattered…
            </>
          ) : (
            "Show where the model looked"
          )}
        </button>
      )}
      {!heat && heatState !== "error" && (
        <p className="small" style={{ marginTop: 6, textAlign: "center" }}>
          Takes about 20–30 seconds.
        </p>
      )}
      {heatState === "error" && (
        <p className="small" style={{ color: "var(--error-ink)" }}>
          {heatErr}
        </p>
      )}

      {cand && <MatchMeter score={cand.score} />}
      {cand && (
        <div style={{ marginTop: 6 }}>
          <NearbyBadge c={cand} />
        </div>
      )}

      {guide ? (
        <div className="callout soft">
          <h2>Field marks to check in your photo</h2>
          <p className="small" style={{ marginBottom: 6 }}>
            Tick the ones you can see. Field marks are written by our team, not the AI.
          </p>
          {guide.marks.map((m, i) => (
            <label key={i} className="check">
              <input type="checkbox" checked={!!checked[i]} onChange={(e) => setChecked({ ...checked, [i]: e.target.checked })} />
              <span>{m}</span>
            </label>
          ))}
          {Object.values(checked).filter(Boolean).length === guide.marks.length && (
            <p style={{ marginTop: 8, fontWeight: 600 }}>All field marks spotted. That's strong evidence. ✓</p>
          )}
        </div>
      ) : (
        <div className="callout soft">
          <h2>About this bird</h2>
          <p>{info?.summary ?? (info === undefined ? "Loading…" : "We don't have field notes for this species yet.")}</p>
        </div>
      )}

      <div className="label">Reference photo</div>
      <RefPhoto scientific={species.scientific_name} common={species.common_name} className="short" />

      {guide?.lookAlikes?.map((l) => (
        <div key={l.name} className="callout warn">
          <h2>Look-alike: {l.name}</h2>
          <p>{l.tip}</p>
        </div>
      ))}

      <p className="small" style={{ marginTop: 14 }}>
        These traits support a suggestion. They don't guarantee an identification.
      </p>
      <button className="btn primary" onClick={() => choose(species, isTop && aiConfident ? "ai_confirmed" : "user_selected", subject)}>
        {subject.sightingId && !session ? "Use this identification" : `Choose ${displayName(species)}`}
      </button>
      {subject.candidates.length > 1 && (
        <button className="btn" onClick={() => push({ name: "compare", subject })}>
          Compare with look-alikes
        </button>
      )}
      <button className="btn" onClick={() => push({ name: "choose", subject })}>
        Change identification
      </button>
    </div>
  );
}

/* --------------------------------------------------------------- compare */

export function Compare({ subject }: { subject: Subject }) {
  const { choose, push } = useApp();
  const pool = subject.candidates.filter((c, i) => i < 2 || c.score >= 0.01).slice(0, 6);
  const [pair, setPair] = useState<[number, number]>([0, 1]);
  const [next, setNext] = useState(2);

  if (pool.length < 2) {
    return (
      <div className="screen">
        <TopBar back="Back" />
        <h1>Nothing to compare</h1>
        <p className="sub">The model only had one suggestion.</p>
        <button className="btn primary" onClick={() => push({ name: "choose", subject })}>
          Choose the identification myself
        </button>
      </div>
    );
  }

  const [a, b] = [pool[pair[0]], pool[pair[1]]];
  const tip =
    fieldGuide(a.scientific_name, a.common_name)?.lookAlikes?.find((l) => l.name.toLowerCase() === displayName(b).toLowerCase())?.tip ??
    fieldGuide(b.scientific_name, b.common_name)?.lookAlikes?.find((l) => l.name.toLowerCase() === displayName(a).toLowerCase())?.tip;

  const showAnother = () => {
    // Replace the weaker-scoring side with the next candidate, like an eye exam.
    const weaker = a.score < b.score ? 0 : 1;
    const p: [number, number] = [...pair];
    p[weaker] = next;
    setPair(p);
    setNext(next + 1);
  };

  return (
    <div className="screen">
      <TopBar back="Back" help />
      <h1>Look for the difference</h1>
      <p className="sub">Which looks closer to your bird? These are similar in appearance.</p>
      <PhotoView src={subject.photos[0]} alt="Your bird photo" className="short" />
      <div className="compare">
        {[a, b].map((c) => (
          <CompareSide key={c.scientific_name} c={c} onChoose={() => choose(toRef(c), "user_selected", subject)} />
        ))}
      </div>
      {tip && (
        <div className="callout warn">
          <h2>How to tell them apart</h2>
          <p>{tip}</p>
        </div>
      )}
      <p className="small" style={{ marginTop: 12 }}>
        Compare these traits with what you saw. Color alone may not settle it, and lighting changes how colors look.
      </p>
      {next < pool.length && (
        <button className="btn" onClick={showAnother}>
          Neither looks right: show another
        </button>
      )}
      <button className="btn" onClick={() => push({ name: "choose", subject })}>
        Search for a different bird
      </button>
      <button className="btn ghost" onClick={() => choose(null, "unidentified", subject)}>
        Keep unidentified
      </button>
    </div>
  );
}

function CompareSide({ c, onChoose }: { c: Candidate; onChoose: () => void }) {
  const guide = fieldGuide(c.scientific_name, c.common_name);
  const info = useTaxon(c.scientific_name, c.common_name);
  return (
    <div className="side">
      <RefPhoto scientific={c.scientific_name} common={c.common_name} />
      <h2>{displayName(c)}</h2>
      <div className="small">{Math.round(c.score * 100)}% match strength</div>
      <NearbyBadge c={c} />
      {guide ? (
        <ul>
          {guide.marks.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      ) : (
        <p className="small" style={{ flex: 1 }}>
          {info?.summary ?? ""}
        </p>
      )}
      <button className="btn primary" onClick={onChoose}>
        Choose
      </button>
    </div>
  );
}

/* --------------------------------------------------- choose / search */

export function ChooseId({ subject }: { subject: Subject }) {
  const { choose } = useApp();
  const [selected, setSelected] = useState<SpeciesRef | null>(null);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searchState, setSearchState] = useState<"idle" | "loading" | "error">("idle");

  useEffect(() => {
    if (q.trim().length < 2) {
      setHits([]);
      return;
    }
    setSearchState("loading");
    const t = setTimeout(() => {
      searchBirds(q)
        .then((h) => {
          setHits(h);
          setSearchState("idle");
        })
        .catch(() => setSearchState("error"));
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const candidates = subject.candidates.filter((c) => c.score >= 0.005).slice(0, 5);

  return (
    <div className="screen">
      <TopBar back="Back" />
      <h1>Choose the identification</h1>
      <p className="sub">Your photo stays here for reference. You have the final say.</p>
      <PhotoView src={subject.photos[0]} alt="Your bird photo" className="short" />

      {candidates.length > 0 && (
        <>
          <div className="label">Model suggestions</div>
          {candidates.map((c) => (
            <CandidateRow
              key={c.scientific_name}
              c={c}
              selected={selected?.scientific_name === c.scientific_name}
              onClick={() => setSelected(toRef(c))}
            />
          ))}
        </>
      )}

      <label className="field">
        <span>Not listed? Search all birds</span>
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Song Sparrow" autoComplete="off" />
      </label>
      {searchState === "loading" && <p className="small">Searching…</p>}
      {searchState === "error" && (
        <div style={{ marginTop: 8 }}>
          <p className="small">Search needs a connection. You can still save this name as typed:</p>
          {q.trim() && (
            <button className="btn" onClick={() => setSelected({ scientific_name: q.trim(), common_name: q.trim() })}>
              Use "{q.trim()}"
            </button>
          )}
        </div>
      )}
      {hits.map((h) => (
        <button
          key={h.scientific_name}
          className={`cand ${selected?.scientific_name === h.scientific_name ? "selected" : ""}`}
          onClick={() => setSelected(toRef(h))}
        >
          <div className="pic">{h.photoUrl && <img src={h.photoUrl} alt="" />}</div>
          <div className="body">
            <div className="name">{h.common_name}</div>
            <div className="sci">{h.scientific_name}</div>
          </div>
        </button>
      ))}

      <button className="btn primary" disabled={!selected} onClick={() => selected && choose(selected, "user_selected", subject)}>
        {selected ? `Use ${displayName(selected)}` : "Select a bird above"}
      </button>
      <button className="btn ghost" onClick={() => choose(null, "unidentified", subject)}>
        Keep unidentified
      </button>
    </div>
  );
}
