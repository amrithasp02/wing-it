"""Species traits for species cards (AVONET; see scripts/build_species_traits.py).

Pure data lookup: it does not need the model, so cards work while BioCLIP is
still loading. Codes are returned as AVONET defines them; the frontend turns
them into plain language.

    migration        1 = resident, 2 = partial migrant, 3 = migratory
    habitat_density  1 = dense, 2 = semi-open, 3 = open
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

TRAITS_PATH = Path(__file__).resolve().parent / "species_traits.json"


@lru_cache(maxsize=1)
def _table() -> dict:
    if not TRAITS_PATH.exists():
        return {"fields": [], "species": {}, "aliases": {}, "citation": None, "by_epithet": {}}
    t = json.loads(TRAITS_PATH.read_text(encoding="utf-8"))
    fam = t["fields"].index("family")
    by_epithet: dict[tuple[str, str], list[str]] = {}
    for key, row in t["species"].items():
        by_epithet.setdefault((key.split()[-1], (row[fam] or "").lower()), []).append(key)
    t["by_epithet"] = by_epithet
    return t


def _key(scientific_name: str) -> str:
    # "Turdus  migratorius migratorius" -> "turdus migratorius" (drop subspecies)
    return " ".join(scientific_name.lower().split()[:2])


def lookup(scientific_name: str, family: str | None = None) -> dict | None:
    """Find a species' traits. With its family, a renamed genus is matched by
    species epithet within that family (e.g. Ardea ibis -> Bubulcus ibis)."""
    t = _table()
    key = _key(scientific_name)
    key = t["aliases"].get(key, key)
    row = t["species"].get(key)
    if row is None and family and " " in key:
        hits = t["by_epithet"].get((key.split()[-1], family.strip().lower()), [])
        if len(hits) == 1:
            row = t["species"][hits[0]]
    if row is None:
        return None
    return dict(zip(t["fields"], row))


def citation() -> str | None:
    return _table().get("citation")
