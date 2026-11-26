import { useEffect, useState, type ReactNode } from "react";
import { useApp } from "../lib/app-context";
import { taxonInfo, type TaxonInfo } from "../lib/inat";
import type { ExplainResult } from "../lib/types";

export function TopBar({ back, help = false }: { back?: string; help?: boolean }) {
  const { pop, openHelp } = useApp();
  return (
    <div className="topbar">
      {back ? (
        <button className="back" onClick={pop}>
          {back}
        </button>
      ) : (
        <span />
      )}
      {help && (
        <button className="icon-btn" onClick={openHelp} aria-label="How Wing It works">
          ?
        </button>
      )}
    </div>
  );
}

/** Plain-language bands so a percentage is never read as a guarantee (UX3). */
export function matchBand(score: number): { label: string; tone: "" | "mid" | "low" } {
  if (score >= 0.75) return { label: "Strong match", tone: "" };
  if (score >= 0.5) return { label: "Good match", tone: "" };
  if (score >= 0.25) return { label: "Possible match", tone: "mid" };
  return { label: "Weak match", tone: "low" };
}

export function MatchMeter({ score }: { score: number }) {
  const band = matchBand(score);
  const pct = Math.round(score * 100);
  return (
    <div className="meter" aria-label={`${band.label}, ${pct} percent match strength`}>
      <div className="track">
        <div className={`fill ${band.tone}`} style={{ width: `${Math.max(3, pct)}%` }} />
      </div>
      <div className="meta">
        <b>{band.label}</b>
        <span>{pct}% match strength</span>
      </div>
    </div>
  );
}

export function useTaxon(scientific?: string, common?: string): TaxonInfo | null | undefined {
  const [info, setInfo] = useState<TaxonInfo | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    setInfo(undefined);
    if (scientific) taxonInfo(scientific, common).then((i) => live && setInfo(i));
    return () => {
      live = false;
    };
  }, [scientific, common]);
  return info;
}

/** Reference photo for a species from iNaturalist (with attribution). */
export function RefPhoto({ scientific, common, className = "square" }: { scientific: string; common?: string; className?: string }) {
  const info = useTaxon(scientific, common);
  return (
    <div className={`photo ${className}`}>
      {info?.photoUrl ? (
        <>
          <img src={info.photoUrl} alt={`Reference photo of ${common || scientific}`} loading="lazy" />
          {info.photoAttribution && <span className="credit">{info.photoAttribution}</span>}
        </>
      ) : (
        <div style={{ display: "grid", placeItems: "center", height: "100%", fontSize: 12, color: "var(--muted)", padding: 8, textAlign: "center" }}>
          {info === undefined ? "Loading photo…" : "No reference photo (offline?)"}
        </div>
      )}
    </div>
  );
}

export function PhotoView({ src, alt, heat, className = "hero", children }: { src: string; alt: string; heat?: ExplainResult | null; className?: string; children?: ReactNode }) {
  return (
    // With a heat map, show the whole uncropped photo so the grid lines up with
    // what the model saw (BioCLIP squashes the full frame to 224x224).
    <div className={heat ? "photo" : `photo ${className}`}>
      <img src={src} alt={alt} style={heat ? { height: "auto" } : undefined} />
      {heat && <HeatOverlay heat={heat} />}
      {children}
    </div>
  );
}

function HeatOverlay({ heat }: { heat: ExplainResult }) {
  const color = (v: number) => {
    const a = Math.max(0, Math.min(1, v)) ** 2.2; // keep weak areas clear so only the strongest regions tint
    // pale -> amber -> red, multiplied over the photo
    const r = 255;
    const g = Math.round(255 - 200 * a);
    const b = Math.round(255 - 235 * a);
    return `rgb(${r},${g},${b})`;
  };
  return (
    <div className="heat" style={{ gridTemplateColumns: `repeat(${heat.cells}, 1fr)`, filter: "blur(10px)" }}>
      {heat.grid.flat().map((v, i) => (
        <div key={i} style={{ background: color(v) }} />
      ))}
    </div>
  );
}

export function Toast({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return (
    <div className="toast" role="status">
      {msg}
    </div>
  );
}

export function Confirm({ title, body, confirm, onConfirm, onCancel }: { title: string; body: string; confirm: string; onConfirm: () => void; onCancel: () => void }) {
  return (
    <div className="backdrop center" onClick={onCancel}>
      <div className="dialog" role="dialog" aria-modal onClick={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        <p className="small" style={{ fontSize: 15 }}>
          {body}
        </p>
        <button className="btn danger" onClick={onConfirm}>
          {confirm}
        </button>
        <button className="btn ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

export function formatDate(iso: string, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, opts);
}

export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
