"""Build the species traits table used for species cards.

Source: AVONET (Tobias et al. 2022, Ecology Letters, doi:10.1111/ele.13898),
morphological, ecological and geographical data for all birds. AVONET ships
the same ~11k species under three taxonomies (BirdLife, eBird, BirdTree). This
script merges them and keeps a few traits a beginner can use:

    mass_g, habitat, habitat_density, migration, diet, lifestyle, family, order

It also maps every bird label the identifier uses (TreeOfLife-200M names) to an
AVONET row, so cards work for model suggestions. When a genus was renamed in
one taxonomy (e.g. Leucolia wagneri vs Amazilia wagneri), the species epithet
is matched within the same family. Names not found are left out; the app hides
the traits section for them.

Output: app/species_traits.json (about 1 MB, committed so the server needs no
spreadsheet libraries). Rebuild only when AVONET or the label set changes:

    pip install openpyxl          # only needed for this script
    python scripts/build_species_traits.py
"""
from __future__ import annotations

import argparse
import json
import math
import sys
import urllib.request
from pathlib import Path

import pandas as pd
from huggingface_hub import hf_hub_download

AVONET_URL = "https://ndownloader.figshare.com/files/34480856"  # AVONET Supplementary dataset 1.xlsx
AVONET_CITATION = (
    "Tobias, J.A. et al. (2022) AVONET: morphological, ecological and geographical data for all birds. "
    "Ecology Letters 25: 581-597. doi:10.1111/ele.13898"
)
TOL_REPO = "imageomics/TreeOfLife-200M"
NAMES_FILE = "embeddings/txt_emb_species.json"

BACKEND = Path(__file__).resolve().parent.parent
DEFAULT_CACHE = BACKEND / "data" / "avonet.xlsx"
DEFAULT_OUT = BACKEND / "app" / "species_traits.json"

# BirdLife first: it has the most species. eBird's taxonomy is closest to
# iNaturalist's, which matters for birds picked through search.
SHEETS = [
    ("AVONET1_BirdLife", "Species1", "Family1", "Order1"),
    ("AVONET2_eBird", "Species2", "Family2", "Order2"),
    ("AVONET3_BirdTree", "Species3", "Family3", "Order3"),
]
FIELDS = ["mass_g", "habitat", "habitat_density", "migration", "diet", "lifestyle", "family", "order"]


def _clean(v):
    if v is None or (isinstance(v, float) and math.isnan(v)):
        return None
    if isinstance(v, float):
        return round(v, 1) if v >= 10 else round(v, 2)
    return str(v).strip() or None


def load_avonet(path: Path) -> dict[str, dict]:
    rows: dict[str, dict] = {}
    for sheet, sp, fam, order in SHEETS:
        df = pd.read_excel(path, sheet_name=sheet)
        print(f"  {sheet}: {len(df):,} species")
        for r in df.to_dict("records"):
            key = str(r[sp]).strip().lower()
            if not key or key in rows:
                continue
            mig, dens = _clean(r["Migration"]), _clean(r["Habitat.Density"])
            rows[key] = {
                "mass_g": _clean(r["Mass"]),
                "habitat": _clean(r["Habitat"]),
                "habitat_density": int(dens) if dens is not None else None,
                "migration": int(mig) if mig is not None else None,
                "diet": _clean(r["Trophic.Niche"]),
                "lifestyle": _clean(r["Primary.Lifestyle"]),
                "family": _clean(r[fam]),
                "order": _clean(r[order]),
            }
    return rows


def app_species() -> list[tuple[str, str]]:
    """(scientific name, family) for every species-level bird label, as identifier.py builds them."""
    names = json.load(open(hf_hub_download(TOL_REPO, NAMES_FILE, repo_type="dataset"), encoding="utf-8"))
    seen: dict[str, str] = {}
    for taxa, _common in names:
        if len(taxa) < 7 or taxa[2] != "Aves" or not taxa[5] or not taxa[6]:
            continue
        seen.setdefault(f"{taxa[5]} {taxa[6]}".lower(), (taxa[4] or "").lower())
    return list(seen.items())


def build(out: Path = DEFAULT_OUT, cache: Path = DEFAULT_CACHE) -> Path:
    if not cache.exists():
        print(f"Downloading AVONET (~21 MB) to {cache} ...")
        cache.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(AVONET_URL, cache)
    print("Reading AVONET ...")
    avonet = load_avonet(cache)

    by_epithet: dict[tuple[str, str], list[str]] = {}
    for key, row in avonet.items():
        by_epithet.setdefault((key.split()[-1], (row["family"] or "").lower()), []).append(key)

    print("Matching the identifier's bird labels (downloads ~90 MB of TreeOfLife names once) ...")
    aliases: dict[str, str] = {}
    exact = missing = 0
    for sci, family in app_species():
        if sci in avonet:
            exact += 1
            continue
        hits = by_epithet.get((sci.split()[-1], family), [])
        if len(hits) == 1:
            aliases[sci] = hits[0]
        else:
            missing += 1
    total = exact + len(aliases) + missing
    print(f"  {total:,} labels: {exact:,} exact, {len(aliases):,} renamed genus, {missing:,} not found")

    table = {
        "source": "AVONET",
        "citation": AVONET_CITATION,
        "fields": FIELDS,
        # Rows as arrays (in FIELDS order) keep the file small.
        "species": {k: [v[f] for f in FIELDS] for k, v in sorted(avonet.items())},
        "aliases": dict(sorted(aliases.items())),
    }
    out.write_text(json.dumps(table, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {out} ({out.stat().st_size / 1e6:.1f} MB)")
    return out


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT)
    ap.add_argument("--cache", type=Path, default=DEFAULT_CACHE, help="where the AVONET spreadsheet is kept")
    args = ap.parse_args(argv)
    build(args.out, args.cache)


if __name__ == "__main__":
    sys.exit(main())
