"""Build the compact bird label index used by the Wing It backend.

BioCLIP-2 ships text embeddings for ~870K taxa in the TreeOfLife-200M dataset
(about 2.7 GB). The app only needs birds, so this script downloads that file
once, keeps every entry in class Aves, and adds a small random sample of other
organisms (mammals, insects, plants, ...) as a *contrast set*. The contrast set
lets the backend estimate "is there a bird in this photo at all?" the same way
pybioclip groups probabilities at higher taxonomic ranks.

Output (in backend/data/):
    bird_index.npz   embeddings [D, N] (float16) + per-column metadata

Usage:
    python scripts/build_bird_index.py            # BioCLIP-2 (default)
    python scripts/build_bird_index.py --contrast-per-class 300

Once built, the file can be shared with teammates so they can skip the large
download (the ~1.7 GB model weights are still fetched on first server start).
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
from huggingface_hub import hf_hub_download

TOL_REPO = "imageomics/TreeOfLife-200M"  # embeddings that match BioCLIP-2
EMB_FILE = "embeddings/txt_emb_species.npy"
NAMES_FILE = "embeddings/txt_emb_species.json"

CONTRAST_CLASSES = [
    "Mammalia", "Insecta", "Reptilia", "Amphibia", "Actinopterygii",
    "Arachnida", "Magnoliopsida", "Liliopsida", "Pinopsida", "Polypodiopsida",
    "Agaricomycetes", "Gastropoda", "Malacostraca", "Bryopsida",
]

DEFAULT_OUT = Path(__file__).resolve().parent.parent / "data" / "bird_index.npz"


def build(out_path: Path = DEFAULT_OUT, contrast_per_class: int = 250, seed: int = 0) -> Path:
    print("Downloading TreeOfLife-200M label names (≈90 MB, cached after first run)...")
    names_path = hf_hub_download(TOL_REPO, NAMES_FILE, repo_type="dataset")
    print("Downloading TreeOfLife-200M text embeddings (≈2.7 GB, cached after first run)...")
    emb_path = hf_hub_download(TOL_REPO, EMB_FILE, repo_type="dataset")

    with open(names_path, encoding="utf-8") as fd:
        names = json.load(fd)  # [[[kingdom, phylum, class, order, family, genus, epithet], common], ...]

    emb = np.load(emb_path, mmap_mode="r")  # shape [D, N]
    if emb.shape[1] != len(names):
        raise SystemExit(f"Embedding/name mismatch: {emb.shape} vs {len(names)} names")

    rng = np.random.default_rng(seed)
    bird_idx: list[int] = []
    by_class: dict[str, list[int]] = {c: [] for c in CONTRAST_CLASSES}
    for i, (taxa, _common) in enumerate(names):
        cls = taxa[2] if len(taxa) > 2 else ""
        if cls == "Aves":
            bird_idx.append(i)
        elif cls in by_class:
            by_class[cls].append(i)

    contrast_idx: list[int] = []
    contrast_group: list[str] = []
    for cls, idxs in by_class.items():
        if not idxs:
            continue
        take = rng.choice(idxs, size=min(contrast_per_class, len(idxs)), replace=False)
        contrast_idx.extend(int(t) for t in take)
        contrast_group.extend([cls] * len(take))

    keep = bird_idx + contrast_idx
    print(f"Keeping {len(bird_idx):,} bird labels + {len(contrast_idx):,} contrast labels")
    sub = np.ascontiguousarray(emb[:, keep]).astype(np.float16)

    def field(i: int, pos: int) -> str:
        taxa = names[i][0]
        return taxa[pos] if len(taxa) > pos else ""

    np.savez_compressed(
        out_path,
        embeddings=sub,
        is_bird=np.array([True] * len(bird_idx) + [False] * len(contrast_idx)),
        order=np.array([field(i, 3) for i in keep]),
        family=np.array([field(i, 4) for i in keep]),
        genus=np.array([field(i, 5) for i in keep]),
        epithet=np.array([field(i, 6) for i in keep]),
        common=np.array([names[i][1] or "" for i in keep]),
        group=np.array(["Aves"] * len(bird_idx) + contrast_group),
        source=np.array([TOL_REPO]),
    )
    print(f"Wrote {out_path} ({out_path.stat().st_size / 1e6:.1f} MB)")
    return out_path


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT)
    ap.add_argument("--contrast-per-class", type=int, default=250)
    ap.add_argument("--seed", type=int, default=0)
    args = ap.parse_args(argv)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    build(args.out, args.contrast_per_class, args.seed)


if __name__ == "__main__":
    sys.exit(main())
