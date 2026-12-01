import { useApp } from "../lib/app-context";
import type { AppMode } from "../lib/types";

const MODES: { mode: AppMode; title: string; desc: string }[] = [
  {
    mode: "quick",
    title: "Quick ID",
    desc: "Get a likely match right away. Clues and comparisons are there when you want them.",
  },
  {
    mode: "learning",
    title: "Learn as I go",
    desc: "Guess before the answer, say how sure you are, and see your progress over time.",
  },
];

/** First-launch screen: pick a mode. It can be changed any time from the home screen. */
export function ModeChoice() {
  const { setMode } = useApp();
  return (
    <div className="screen" style={{ paddingBottom: 40 }}>
      <h1 className="hero" style={{ marginTop: 28 }}>
        Welcome to Wing It
      </h1>
      <p className="sub">How do you want to use the app? You can switch any time.</p>
      {MODES.map((m) => (
        <button key={m.mode} className="mode-card" onClick={() => setMode(m.mode)}>
          <span className="mode-title">{m.title}</span>
          <span className="mode-desc">{m.desc}</span>
        </button>
      ))}
    </div>
  );
}

/** Compact Quick / Learning switch shown on the home screen. */
export function ModeSwitch() {
  const { mode, setMode, toast } = useApp();
  const pick = (m: AppMode) => {
    if (m === mode) return;
    setMode(m);
    toast(m === "learning" ? "Learning mode on: you'll guess before seeing the answer" : "Quick mode on");
  };
  return (
    <div className="mode-switch" role="radiogroup" aria-label="App mode">
      {(["quick", "learning"] as AppMode[]).map((m) => (
        <button key={m} role="radio" aria-checked={mode === m} className={mode === m ? "on" : ""} onClick={() => pick(m)}>
          {m === "quick" ? "Quick mode" : "Learning mode"}
        </button>
      ))}
    </div>
  );
}
