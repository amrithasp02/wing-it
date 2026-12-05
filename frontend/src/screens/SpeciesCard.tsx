import { useEffect, useState } from "react";
import { displayName, useApp } from "../lib/app-context";
import { fieldGuide } from "../lib/fieldmarks";
import { describeTraits, getTraits } from "../lib/traits";
import type { SpeciesTraits } from "../lib/types";
import { PhotoView, RefPhoto, TopBar, formatDate, useTaxon } from "../components/ui";

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/**
 * A field-guide card for a saved sighting's species: how to recognize it next
 * time, look-alikes, and facts. Shown right after saving (`fresh`) and from any
 * sighting. Content comes from the team's field marks, AVONET, and Wikipedia
 * via iNaturalist; none of it is AI-generated.
 */
export function SpeciesCard({ id, fresh = false }: { id: string; fresh?: boolean }) {
  const { sightings, pop, reset, nearby } = useApp();
  const s = sightings.find((x) => x.id === id);
  const species = s?.species ?? null;
  const info = useTaxon(species?.scientific_name, species?.common_name);
  const [traits, setTraits] = useState<SpeciesTraits | null | undefined>(undefined);

  // The model's labels carry the family (lets renamed genera match AVONET); for
  // birds picked through search, fall back to iNaturalist's family.
  const cand = species ? s!.aiSuggestions.find((c) => same(c.scientific_name, species.scientific_name)) : undefined;
  const family = cand?.family || info?.family?.name;
  const waitForFamily = !cand?.family && info === undefined;

  useEffect(() => {
    if (!species || waitForFamily) return;
    let live = true;
    getTraits(species.scientific_name, family).then((t) => live && setTraits(t));
    return () => {
      live = false;
    };
  }, [species?.scientific_name, family, waitForFamily]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!s || !species) {
    return (
      <div className="screen">
        <TopBar back="Back" />
        <p className="sub">There's no identified species for this sighting.</p>
      </div>
    );
  }

  const name = displayName(species);
  const all = sightings.filter((x) => x.species && same(x.species.scientific_name, species.scientific_name)).sort((a, b) => a.createdAt - b.createdAt);
  const nth = all.findIndex((x) => x.id === s.id) + 1;
  const first = all[0];
  const guide = fieldGuide(species.scientific_name, species.common_name);
  const facts = traits ? describeTraits(traits, species.scientific_name) : null;
  const factRows = facts
    ? ([
        ["Size", facts.size],
        ["Diet", facts.diet],
        ["Feeding", facts.lifestyle],
        ["Habitat", facts.habitat],
        ["Seasons", facts.migration],
      ].filter(([, v]) => v) as [string, string][])
    : [];
  const familyLabel = info?.family ? (info.family.common ? `${info.family.common} · ${info.family.name}` : info.family.name) : cand?.family;

  return (
    <div className="screen">
      <TopBar back="Sighting" help />

      {fresh && (
        <div className="callout soft new-species">
          {nth <= 1 ? (
            <>
              <h2>New species for your scrapbook!</h2>
              <p>This is your first {name}. Here's how to recognize it next time.</p>
            </>
          ) : (
            <>
              <h2>Seen again: your {ordinal(nth)} {name}</h2>
              <p>A quick refresher. How many of these field marks did you notice this time?</p>
            </>
          )}
        </div>
      )}

      <h1>{name}</h1>
      <div className="sci">{species.scientific_name}</div>
      <p className="sub" style={{ marginTop: 6 }}>
        {familyLabel && <>{familyLabel} · </>}
        {all.length === 1 ? "Seen once" : `Seen ${all.length} times`}
        {first && `, first on ${formatDate(first.date, { month: "short", day: "numeric", year: "numeric" })}`}
      </p>

      <div className="pair">
        <figure>
          <PhotoView src={s.photos[0]} alt={`Your photo of a ${name}`} className="square" />
          <figcaption>Your photo</figcaption>
        </figure>
        <figure>
          <RefPhoto scientific={species.scientific_name} common={species.common_name} />
          <figcaption>Reference</figcaption>
        </figure>
      </div>

      <div className="label">How to recognize it</div>
      {guide ? (
        <div className="card">
          <ul className="marks">
            {guide.marks.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
          <p className="small" style={{ marginTop: 8 }}>
            Field marks written by our team.
          </p>
        </div>
      ) : (
        <div className="card">
          <p style={{ margin: 0 }}>
            We haven't written field marks for this bird yet. Compare your photo with the reference: look at the bill shape, face pattern, and
            wing markings, and jot what stands out in your field note.
          </p>
        </div>
      )}
      {guide?.lookAlikes?.map((l) => (
        <div key={l.name} className="callout warn">
          <h2>Don't confuse it with: {l.name}</h2>
          <p>{l.tip}</p>
        </div>
      ))}

      {(traits === undefined || factRows.length > 0) && (
        <>
          <div className="label">At a glance</div>
          <div className="card">
            {traits === undefined ? (
              <p className="small" style={{ margin: 0 }}>
                Loading facts…
              </p>
            ) : (
              <>
                <dl className="facts">
                  {factRows.map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                  {nearby && (
                    <div>
                      <dt>Near you</dt>
                      <dd>
                        {nearby.has(species.scientific_name.toLowerCase())
                          ? "Reported near you on iNaturalist"
                          : "Rarely reported near you on iNaturalist"}
                      </dd>
                    </div>
                  )}
                </dl>
                <p className="small" style={{ marginTop: 8 }}>
                  Species-wide averages from AVONET (Tobias et al. 2022). Size is compared by weight.
                </p>
              </>
            )}
          </div>
        </>
      )}

      {info?.about && (
        <>
          <div className="label">About</div>
          <div className="card">
            <p style={{ margin: 0 }}>{info.about}</p>
            <p className="small" style={{ marginTop: 8 }}>
              From Wikipedia (CC BY-SA) via iNaturalist.{" "}
              {info.wikipediaUrl && (
                <a className="link" href={info.wikipediaUrl} target="_blank" rel="noreferrer">
                  Read more
                </a>
              )}
            </p>
          </div>
        </>
      )}

      {fresh ? (
        <>
          <button className="btn primary" onClick={pop}>
            Done
          </button>
          <button className="btn" onClick={() => reset("identify", [{ name: "home" }])}>
            Identify another bird
          </button>
        </>
      ) : (
        <button className="btn" onClick={pop}>
          Back to sighting
        </button>
      )}
    </div>
  );
}
