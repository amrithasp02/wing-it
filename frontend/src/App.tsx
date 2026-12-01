import { useCallback, useEffect, useRef, useState } from "react";
import { AppCtx, MODE_KEY, type AppApi, type Screen, type Subject, type Tab } from "./lib/app-context";
import { deleteSighting, listSightings, putSighting } from "./lib/db";
import { nearbySpecies } from "./lib/inat";
import type { AppMode, IdSession, IdSource, Sighting, SpeciesRef } from "./lib/types";
import { Toast } from "./components/ui";
import { HelpSheet } from "./components/HelpSheet";
import { Analyzing, Home, Preview } from "./screens/Identify";
import { Quiz, Result } from "./screens/Result";
import { ChooseId, Clues, Compare } from "./screens/Explore";
import { Detail, EditSighting, SaveSighting, Scrapbook } from "./screens/Scrapbook";
import { ModeChoice } from "./screens/ModeChoice";

type Stacks = Record<Tab, Screen[]>;
const ROOT: Stacks = { identify: [{ name: "home" }], scrapbook: [{ name: "scrapbook" }] };

export default function App() {
  const [tab, setTab] = useState<Tab>("identify");
  const [stacks, setStacks] = useState<Stacks>(ROOT);
  const [session, setSession] = useState<IdSession | null>(null);
  const [sightings, setSightings] = useState<Sighting[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const [nearby, setNearby] = useState<Set<string> | null>(null);
  const [mode, setModeState] = useState<AppMode | null>(() => {
    const m = localStorage.getItem(MODE_KEY);
    return m === "quick" || m === "learning" ? m : null; // null = first launch, ask
  });
  const setMode = (m: AppMode) => {
    localStorage.setItem(MODE_KEY, m);
    setModeState(m);
  };
  const toastTimer = useRef<number | undefined>(undefined);
  const tabRef = useRef(tab);
  tabRef.current = tab;

  const refresh = useCallback(async () => setSightings(await listSightings()), []);
  useEffect(() => {
    refresh();
  }, [refresh]);

  // When an identification ends (saved, discarded), the Identify tab starts fresh.
  useEffect(() => {
    if (!session) setStacks((st) => (st.identify.length > 1 ? { ...st, identify: ROOT.identify } : st));
  }, [session]);

  const current = stacks[tab][stacks[tab].length - 1];
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [current, tab]);

  // Hardware/browser back button pops the in-app stack.
  const popInternal = useCallback(() => {
    setStacks((st) => {
      const t = tabRef.current;
      return st[t].length > 1 ? { ...st, [t]: st[t].slice(0, -1) } : st;
    });
  }, []);
  useEffect(() => {
    const onPop = () => popInternal();
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [popInternal]);

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(null), 2600);
  }, []);

  const push = (s: Screen) => {
    history.pushState(null, "");
    setStacks((st) => ({ ...st, [tab]: [...st[tab], s] }));
  };
  const pop = () => {
    if (stacks[tab].length > 1) history.back();
  };
  const replace = (s: Screen) => setStacks((st) => ({ ...st, [tab]: [...st[tab].slice(0, -1), s] }));
  const reset = (t: Tab, stack: Screen[]) => {
    setStacks((st) => ({ ...st, [t]: stack }));
    setTab(t);
  };

  const saveSighting = async (s: Sighting) => {
    await putSighting(s);
    await refresh();
  };
  const removeSighting = async (id: string) => {
    await deleteSighting(id);
    await refresh();
  };

  const choose = (species: SpeciesRef | null, source: IdSource, subject?: Subject) => {
    if (session) {
      push({ name: "save", species, source });
      return;
    }
    // Revisiting a saved sighting: update it in place.
    const existing = subject?.sightingId ? sightings.find((s) => s.id === subject.sightingId) : undefined;
    if (existing) {
      saveSighting({ ...existing, species, source }).then(() => {
        toast("Identification updated");
        reset("scrapbook", [{ name: "scrapbook" }, { name: "detail", id: existing.id }]);
      });
    }
  };

  const api: AppApi = {
    tab,
    push,
    pop,
    replace,
    reset,
    session,
    setSession,
    sightings,
    saveSighting,
    removeSighting,
    toast,
    openHelp: () => setHelp(true),
    choose,
    nearby,
    enableNearby: async () => {
      const set = await nearbySpecies();
      setNearby(set);
      toast(`Found ${set.size} bird species reported near you`);
    },
    mode: mode ?? "quick",
    setMode,
  };

  const switchTab = (t: Tab) => {
    if (t === tab) setStacks((st) => ({ ...st, [t]: ROOT[t] }));
    setTab(t);
  };

  return (
    <AppCtx.Provider value={api}>
      <div className="app">
        {mode === null ? (
          <ModeChoice />
        ) : (
          <>
            <ScreenView screen={current} />
            <nav className="tabbar">
              <button className={tab === "identify" ? "on" : ""} onClick={() => switchTab("identify")}>
                Identify
              </button>
              <button className={tab === "scrapbook" ? "on" : ""} onClick={() => switchTab("scrapbook")}>
                Scrapbook
              </button>
            </nav>
          </>
        )}
        <Toast msg={toastMsg} />
        {help && <HelpSheet onClose={() => setHelp(false)} />}
      </div>
    </AppCtx.Provider>
  );
}

function ScreenView({ screen }: { screen: Screen }) {
  switch (screen.name) {
    case "home":
      return <Home />;
    case "preview":
      return <Preview />;
    case "analyzing":
      return <Analyzing />;
    case "result":
      return <Result />;
    case "quiz":
      return <Quiz />;
    case "clues":
      return <Clues key={screen.species.scientific_name} subject={screen.subject} species={screen.species} />;
    case "compare":
      return <Compare subject={screen.subject} />;
    case "choose":
      return <ChooseId subject={screen.subject} />;
    case "save":
      return <SaveSighting species={screen.species} source={screen.source} />;
    case "scrapbook":
      return <Scrapbook />;
    case "detail":
      return <Detail id={screen.id} />;
    case "edit":
      return <EditSighting id={screen.id} />;
  }
}
