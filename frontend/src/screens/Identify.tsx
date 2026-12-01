import { useEffect, useRef, useState } from "react";
import { quizDefault, rememberQuizPref, useApp } from "../lib/app-context";
import { ApiError, checkQuality, fileToPhoto, health, identify, uid } from "../lib/api";
import type { Photo, PhotoQuality, Sighting } from "../lib/types";
import { PhotoView, RefPhoto, TopBar, todayIso } from "../components/ui";
import { ModeSwitch } from "./ModeChoice";

const MAX_PHOTOS = 4;

/** Hidden file inputs: one opens the camera on phones, one opens the library. */
function usePhotoPicker(onPhotos: (p: Photo[]) => void) {
  const camRef = useRef<HTMLInputElement>(null);
  const libRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const handle = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      const photos = await Promise.all(Array.from(files).slice(0, MAX_PHOTOS).map((f) => fileToPhoto(f)));
      onPhotos(photos);
    } catch {
      alert("Sorry, that file couldn't be opened as a photo.");
    } finally {
      setBusy(false);
      if (camRef.current) camRef.current.value = "";
      if (libRef.current) libRef.current.value = "";
    }
  };
  const inputs = (
    <>
      <input ref={camRef} className="sr" type="file" accept="image/*" capture="environment" onChange={(e) => handle(e.target.files)} />
      <input ref={libRef} className="sr" type="file" accept="image/*" multiple onChange={(e) => handle(e.target.files)} />
    </>
  );
  return { inputs, busy, openCamera: () => camRef.current?.click(), openLibrary: () => libRef.current?.click() };
}

export function Home() {
  const { push, setSession, reset, openHelp, sightings, mode } = useApp();
  const [status, setStatus] = useState<{ status: string; detail: string } | null | undefined>(undefined);
  const pending = sightings.filter((s) => s.source === "pending").length;

  useEffect(() => {
    let live = true;
    const poll = async () => {
      const h = await health();
      if (!live) return;
      setStatus(h);
      if (h?.status === "loading") setTimeout(poll, 4000);
    };
    poll();
    return () => {
      live = false;
    };
  }, []);

  const picker = usePhotoPicker((photos) => {
    setSession({ photos, learnMode: quizDefault(mode), result: null });
    push({ name: "preview" });
  });

  return (
    <div className="screen">
      <TopBar help />
      <h1 className="hero">Wing It</h1>
      <p className="sub">Your birdwatching companion</p>
      <ModeSwitch />
      <RefPhoto scientific="Turdus migratorius" common="American Robin" className="hero" />
      {picker.inputs}
      <div className="row">
        <button className="btn primary" onClick={picker.openCamera} disabled={picker.busy}>
          📷 Take a photo
        </button>
        <button className="btn primary" onClick={picker.openLibrary} disabled={picker.busy}>
          🖼 Upload
        </button>
      </div>
      {picker.busy && <p className="small">Preparing photo…</p>}

      <ServiceStatus status={status} />

      <div className="callout soft">
        <h2>How it works</h2>
        <p>
          Snap or upload a bird photo. You'll get a likely match right away. Then you can check the clues, compare look-alikes, and decide
          what goes in your scrapbook. <button className="link" onClick={openHelp}>More about the AI</button>
        </p>
      </div>
      <button className="btn" onClick={() => reset("scrapbook", [{ name: "scrapbook" }])}>
        Open my scrapbook →
      </button>
      {pending > 0 && (
        <p className="small" style={{ textAlign: "center", marginTop: 10 }}>
          You have {pending} saved {pending === 1 ? "photo" : "photos"} waiting to be identified.
        </p>
      )}
    </div>
  );
}

function ServiceStatus({ status }: { status: { status: string; detail: string } | null | undefined }) {
  if (status === undefined || status?.status === "ready") return null;
  if (status === null)
    return (
      <div className="callout warn">
        <h2>Identifier offline</h2>
        <p>You can still take photos and save them. We'll identify them when you're back online.</p>
      </div>
    );
  if (status.status === "loading")
    return (
      <p className="small" style={{ marginTop: 10 }}>
        <span className="spinner" /> The identifier is warming up: {status.detail}
      </p>
    );
  return (
    <div className="callout error">
      <h2>Identifier unavailable</h2>
      <p>{status.detail}</p>
    </div>
  );
}

export function Preview() {
  const { session, setSession, push, pop, saveSighting, toast, reset, mode } = useApp();
  const [active, setActive] = useState(0);
  const [quality, setQuality] = useState<PhotoQuality[] | null>(null);
  const photos = session?.photos ?? [];

  const picker = usePhotoPicker((more) =>
    setSession((s) => (s ? { ...s, photos: [...s.photos, ...more].slice(0, MAX_PHOTOS) } : s)),
  );

  // Real-time photo check before the user taps Identify (error prevention).
  const key = photos.map((p) => p.id).join(",");
  useEffect(() => {
    setQuality(null);
    if (!photos.length) return;
    checkQuality(photos)
      .then((r) => setQuality(r.photos))
      .catch(() => setQuality(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!session || !photos.length) {
    return (
      <div className="screen">
        <TopBar back="Home" />
        <p className="sub">No photo selected.</p>
        <button className="btn primary" onClick={pop}>
          Go back
        </button>
      </div>
    );
  }

  const shown = photos[Math.min(active, photos.length - 1)];
  const issues = quality?.flatMap((q, i) => q.issues.map((iss) => ({ ...iss, photo: i }))) ?? [];
  const uniqueIssues = Array.from(new Map(issues.map((i) => [i.code, i])).values());

  const removePhoto = (id: string) => {
    setSession((s) => (s ? { ...s, photos: s.photos.filter((p) => p.id !== id) } : s));
    setActive(0);
  };

  const saveForLater = async () => {
    const s: Sighting = {
      id: uid(),
      createdAt: Date.now(),
      date: todayIso(),
      place: "",
      note: "",
      photos: photos.map((p) => p.dataUrl),
      species: null,
      source: "pending",
      aiSuggestions: [],
      aiStatus: null,
      favorite: false,
    };
    await saveSighting(s);
    setSession(null);
    toast("Saved. Identify it later from your scrapbook.");
    reset("scrapbook", [{ name: "scrapbook" }, { name: "detail", id: s.id }]);
  };

  return (
    <div className="screen">
      <TopBar back="Home" help />
      <h1>Ready to identify?</h1>
      <p className="sub">
        {photos.length > 1 ? `${photos.length} photos of the same bird. More angles help.` : "Add another angle of the same bird if you have one."}
      </p>
      <PhotoView src={shown.dataUrl} alt="Your bird photo" />
      {picker.inputs}
      <div className="thumb-row">
        {photos.map((p, i) => (
          <button key={p.id} className={`thumb ${p === shown ? "active" : ""}`} onClick={() => setActive(i)} aria-label={`Photo ${i + 1}`}>
            <img src={p.dataUrl} alt="" />
            {photos.length > 1 && (
              <span
                className="x"
                role="button"
                aria-label="Remove photo"
                onClick={(e) => {
                  e.stopPropagation();
                  removePhoto(p.id);
                }}
              >
                ✕
              </span>
            )}
          </button>
        ))}
        {photos.length < MAX_PHOTOS && (
          <button className="thumb add" onClick={picker.openLibrary} aria-label="Add another photo">
            +
          </button>
        )}
      </div>

      {uniqueIssues.length > 0 && (
        <div className="callout warn">
          <h2>Heads up before you identify</h2>
          {uniqueIssues.map((i) => (
            <p key={i.code} style={{ marginTop: 4 }}>
              {i.message}
            </p>
          ))}
          <p style={{ marginTop: 8, fontSize: 14 }}>
            <b>Tip:</b> zoom in or crop so the bird fills more of the frame, or add a second photo. You can still try identifying this one.
          </p>
        </div>
      )}

      {/* Learning mode always quizzes first, so the toggle is Quick-mode only. */}
      {mode === "quick" && (
        <label className="toggle">
          <div>
            <div style={{ fontWeight: 600 }}>Quiz me first</div>
            <div className="small">Guess from a few options before the answer is shown. Good for learning.</div>
          </div>
          <input
            type="checkbox"
            checked={session.learnMode}
            onChange={(e) => {
              rememberQuizPref(mode, e.target.checked);
              setSession((s) => (s ? { ...s, learnMode: e.target.checked } : s));
            }}
          />
        </label>
      )}

      <button className="btn primary" onClick={() => push({ name: "analyzing" })}>
        Identify this bird
      </button>
      <button className="btn" onClick={saveForLater}>
        Save for later (no signal?)
      </button>
      <details className="more">
        <summary>Photo tips</summary>
        <ul className="small" style={{ fontSize: 14, paddingLeft: 18 }}>
          <li>Crop so the bird fills a good part of the frame.</li>
          <li>Side views showing the head, bill, and wings work best.</li>
          <li>Several photos of the same bird from different angles help the model.</li>
          <li>Backlit or very distant birds often can't be identified reliably.</li>
        </ul>
      </details>
    </div>
  );
}

export function Analyzing() {
  const { session, setSession, replace, pop, push } = useApp();
  const [step, setStep] = useState(0);
  const [error, setError] = useState<ApiError | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!session) return;
    let live = true;
    setError(null);
    setStep(0);
    const t1 = setTimeout(() => live && setStep(1), 500);
    identify(session.photos)
      .then((result) => {
        if (!live) return;
        setStep(3);
        setSession((s) => (s ? { ...s, result, quizGuess: undefined } : s));
        const quizzable = session.learnMode && (result.status === "confident" || result.status === "uncertain");
        setTimeout(() => live && replace({ name: quizzable ? "quiz" : "result" }), 250);
      })
      .catch((e) => {
        if (!live) return;
        setError(e instanceof ApiError ? e : new ApiError("server", "Something went wrong."));
      });
    return () => {
      live = false;
      clearTimeout(t1);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  if (!session) return null;

  if (error) {
    const title =
      error.kind === "offline" ? "Can't reach the identifier" : error.kind === "warming_up" ? "Still warming up" : "Couldn't identify this photo";
    return (
      <div className="screen">
        <TopBar back="Photo" />
        <h1>{title}</h1>
        <PhotoView src={session.photos[0].dataUrl} alt="Your bird photo" className="short" />
        <div className="callout error">
          <h2>{error.kind === "offline" ? "No connection" : "Not identified yet"}</h2>
          <p>{error.message}</p>
          {error.kind === "offline" && <p style={{ marginTop: 6 }}>Your photo is safe. Save it now and identify it when you have signal.</p>}
        </div>
        <button className="btn primary" onClick={() => setAttempt((a) => a + 1)}>
          Try again
        </button>
        {error.kind !== "bad_input" && (
          <button className="btn" onClick={pop}>
            Back to photo to save for later
          </button>
        )}
        <button
          className="btn ghost"
          onClick={() =>
            push({ name: "choose", subject: { photos: session.photos.map((p) => p.dataUrl), candidates: [], sightingId: session.editingId } })
          }
        >
          I know this bird: enter it myself
        </button>
      </div>
    );
  }

  const steps = ["Checking your photo", "Comparing with 11,000+ bird species", "Weighing look-alikes"];
  return (
    <div className="screen analyzing">
      <TopBar />
      <h1>Analyzing photo…</h1>
      <p className="sub">This usually takes a few seconds.</p>
      <PhotoView src={session.photos[0].dataUrl} alt="Your bird photo">
        <div className="scan" />
      </PhotoView>
      <ul className="steps">
        {steps.map((s, i) => (
          <li key={s} className={step > i || (step === 1 && i === 0) ? "done" : ""}>
            {s}
          </li>
        ))}
      </ul>
    </div>
  );
}
