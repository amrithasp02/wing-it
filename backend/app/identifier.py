"""BioCLIP-powered bird identification.

Pipeline for one sighting (1-4 photos of the same bird):

1. Encode each photo with the BioCLIP image encoder and average the normalized
   embeddings (several photos of one bird -> one, steadier embedding).
2. Score the embedding against a label set made of
     * every bird species in TreeOfLife (class Aves),
     * a small random sample of non-bird organisms (contrast set), and
     * a handful of "no organism" scene prompts (sky, foliage, ...).
   From the similarities we get:
     p_bird      = softmax over *group-averaged* scores (birds vs mammals vs
                   plants vs scenery ...). Averaging within each group stops
                   the 11K bird labels from out-voting the small contrast set.
                                                     -> "is there a bird?"
     species     = softmax over bird labels only     -> top-k candidates
     genus       = species probabilities summed      -> fallback when the
                                                        species is unclear
3. A decision rule turns those numbers into one of four result states the UI
   understands: confident / uncertain / no_bird / low_detail.

The probabilities are softmax scores over a fixed label set. They rank
candidates well but are not calibrated likelihoods, so the UI shows them as
"match strength" with plain-language bands, never as a guarantee.
"""
from __future__ import annotations

import logging
import os
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import PIL.Image
import torch
import torch.nn.functional as F

from bioclip import BIOCLIP_V2_MODEL_STR
from bioclip.predict import BaseClassifier, create_bioclip_tokenizer

log = logging.getLogger("wingit.identifier")

SCENE_PROMPTS = [
    "a photo of tree branches and leaves",
    "a photo of an empty sky",
    "a landscape photo of grass and trees",
    "a photo of a building",
    "a photo of a person",
    "a very blurry photo with no animal in it",
]

# Plain-language names for "this looks more like ..." messages. Groups not listed
# (fungi, snails, ...) are still used for the bird check but never named, because
# naming an odd runner-up ("looks like a mushroom") confuses more than it helps.
GROUP_LABELS = {
    "Mammalia": "a mammal", "Insecta": "an insect", "Reptilia": "a reptile",
    "Amphibia": "an amphibian", "Actinopterygii": "a fish",
    "Magnoliopsida": "plants", "Liliopsida": "plants", "Pinopsida": "conifer branches",
    "Polypodiopsida": "plants", "scene": "scenery without a bird",
}


@dataclass
class Thresholds:
    """Decision rule knobs (overridable with WINGIT_* environment variables)."""
    min_bird: float = float(os.getenv("WINGIT_MIN_BIRD", 0.50))         # below -> no_bird
    confident_top: float = float(os.getenv("WINGIT_CONFIDENT_TOP", 0.60))
    confident_margin: float = float(os.getenv("WINGIT_CONFIDENT_MARGIN", 0.30))
    uncertain_top: float = float(os.getenv("WINGIT_UNCERTAIN_TOP", 0.12))  # below -> low_detail
    genus_group: float = float(os.getenv("WINGIT_GENUS_GROUP", 0.60))


def _title(name: str) -> str:
    """TreeOfLife common names mix cases ("House finch"); use field-guide style ("House Finch")."""
    return " ".join(w[:1].upper() + w[1:] for w in name.split(" ")) if name else ""


def pick_device() -> str:
    pref = os.getenv("WINGIT_DEVICE")
    if pref:
        return pref
    if torch.cuda.is_available():
        return "cuda"
    if torch.backends.mps.is_available():
        return "mps"
    return "cpu"


class _Encoder(BaseClassifier):
    """pybioclip's BaseClassifier gives us model loading + preprocessing."""


class BirdIdentifier:
    def __init__(self, index_path: Path, model_str: str = BIOCLIP_V2_MODEL_STR, device: str | None = None):
        self.device = device or pick_device()
        self.model_str = model_str
        self.thresholds = Thresholds()
        log.info("Loading %s on %s ...", model_str, self.device)
        self.enc = _Encoder(model_str=model_str, device=self.device)
        # pybioclip wraps the model in torch.compile; eager mode starts faster and
        # avoids backend issues on Apple Silicon.
        if hasattr(self.enc.model, "_orig_mod"):
            self.enc.model = self.enc.model._orig_mod
        self.enc.model.eval()
        self.logit_scale = float(self.enc.model.logit_scale.exp().item())
        self._load_index(index_path)
        log.info("Ready: %d bird species, %d labels total", len(self.species), self.text.shape[1])

    # ------------------------------------------------------------------ index
    def _load_index(self, index_path: Path) -> None:
        data = np.load(index_path)
        emb = torch.from_numpy(data["embeddings"].astype(np.float32))
        is_bird = data["is_bird"].astype(bool)
        genus, epithet, common = data["genus"], data["epithet"], data["common"]
        order, family, group = data["order"], data["family"], data["group"]

        scene = self._encode_text(SCENE_PROMPTS).cpu()  # [D, S]
        self.text = F.normalize(torch.cat([emb, scene], dim=1), dim=0).to(self.device)
        n_tol = emb.shape[1]
        self.is_bird = torch.tensor(np.concatenate([is_bird, np.zeros(len(SCENE_PROMPTS), bool)]), device=self.device)
        self.col_group = list(group) + ["scene"] * len(SCENE_PROMPTS)

        # Several TreeOfLife rows can describe the same species; merge them.
        species_of_col = np.full(n_tol + len(SCENE_PROMPTS), -1, dtype=np.int64)
        key_to_sid: dict[str, int] = {}
        self.species: list[dict] = []
        for col in np.nonzero(is_bird)[0]:
            g, e = str(genus[col]), str(epithet[col])
            if not g:
                continue
            sci = f"{g} {e}".strip()
            sid = key_to_sid.get(sci)
            if sid is None:
                sid = len(self.species)
                key_to_sid[sci] = sid
                self.species.append({
                    "scientific_name": sci,
                    "common_name": _title(str(common[col])),
                    "genus": g,
                    "family": str(family[col]),
                    "order": str(order[col]),
                    "rank": "species" if e else "genus",
                })
            elif not self.species[sid]["common_name"] and common[col]:
                self.species[sid]["common_name"] = _title(str(common[col]))
            species_of_col[col] = sid
        self.key_to_sid = key_to_sid
        self.species_of_col = torch.from_numpy(species_of_col).to(self.device)
        self.bird_cols = torch.nonzero(self.species_of_col >= 0).squeeze(1)
        self.bird_col_sid = self.species_of_col[self.bird_cols]

        # Column indices per organism group, for the bird-presence check.
        cols_by_group: dict[str, list[int]] = defaultdict(list)
        for col, g in enumerate(self.col_group):
            cols_by_group[g].append(col)
        self.group_names = list(cols_by_group)
        self.group_cols = [torch.tensor(c, device=self.device) for c in cols_by_group.values()]
        self.group_logn = torch.tensor([float(np.log(len(c))) for c in cols_by_group.values()], dtype=torch.float32, device=self.device)
        self.aves_group = self.group_names.index("Aves")

    @torch.no_grad()
    def _encode_text(self, prompts: list[str]) -> torch.Tensor:
        tok = create_bioclip_tokenizer(self.model_str)(prompts).to(self.device)
        feats = F.normalize(self.enc.model.encode_text(tok), dim=-1)
        return feats.T  # [D, S]

    # -------------------------------------------------------------- inference
    @torch.no_grad()
    def _image_features(self, images: list[PIL.Image.Image]) -> torch.Tensor:
        batch = torch.stack([self.enc.preprocess(im.convert("RGB")) for im in images]).to(self.device)
        return F.normalize(self.enc.model.encode_image(batch), dim=-1)

    def _probs(self, feats: torch.Tensor) -> torch.Tensor:
        return F.softmax(self.logit_scale * feats @ self.text, dim=-1)

    def _group_probs(self, logits: torch.Tensor) -> torch.Tensor:
        """[N_labels] logits -> [N_groups] probabilities using size-normalised logsumexp."""
        scores = torch.stack([torch.logsumexp(logits[c], 0) for c in self.group_cols]) - self.group_logn
        return F.softmax(scores, dim=0)

    def _species_probs(self, probs: torch.Tensor) -> torch.Tensor:
        """[B, N_labels] -> [B, N_species], summed over duplicate rows (unnormalised)."""
        out = torch.zeros(probs.shape[0], len(self.species), device=probs.device)
        out.index_add_(1, self.bird_col_sid, probs[:, self.bird_cols])
        return out

    @torch.no_grad()
    def identify(self, images: list[PIL.Image.Image], k: int = 5) -> dict:
        feats = self._image_features(images)
        feat = F.normalize(feats.mean(dim=0, keepdim=True), dim=-1)
        logits = (self.logit_scale * feat @ self.text)[0]
        probs = F.softmax(logits, dim=-1)

        gp = self._group_probs(logits)
        p_bird = float(gp[self.aves_group])
        sp = self._species_probs(probs[None])[0]
        sp_cond = sp / sp.sum().clamp_min(1e-12)  # P(species | bird)

        top = torch.topk(sp_cond, k=min(k, len(self.species)))
        candidates = []
        for p, sid in zip(top.values.tolist(), top.indices.tolist()):
            s = self.species[sid]
            candidates.append({**s, "score": round(p, 4)})

        genus_scores: dict[str, float] = defaultdict(float)
        for p, sid in zip(*[t.tolist() for t in torch.topk(sp_cond, k=min(200, len(self.species)))]):
            genus_scores[self.species[sid]["genus"]] += p
        top_genus, top_genus_p = max(genus_scores.items(), key=lambda kv: kv[1])

        # What the photo most looks like if not a bird (for the failure message).
        looks_like = None
        order = torch.argsort(gp, descending=True).tolist()
        for gi in order:
            name = self.group_names[gi]
            if name != "Aves":
                looks_like = GROUP_LABELS.get(name)  # None for groups we don't name to users
                break

        t = self.thresholds
        c1 = candidates[0]["score"]
        c2 = candidates[1]["score"] if len(candidates) > 1 else 0.0
        if p_bird < t.min_bird:
            status = "no_bird"
        elif c1 >= t.confident_top and (c1 - c2) >= t.confident_margin:
            status = "confident"
        elif c1 >= t.uncertain_top:
            status = "uncertain"
        else:
            status = "low_detail"

        genus_hint = None
        if status in ("uncertain", "low_detail") and top_genus_p >= t.genus_group:
            members = [c["common_name"] or c["scientific_name"] for c in candidates if c["genus"] == top_genus][:3]
            genus_hint = {"genus": top_genus, "score": round(top_genus_p, 4), "examples": members}

        return {
            "status": status,
            "bird_score": round(p_bird, 4),
            "candidates": candidates,
            "genus_hint": genus_hint,
            "looks_like": looks_like if status == "no_bird" else None,
            "n_photos": len(images),
            "model": self.model_str.replace("hf-hub:", ""),
        }

    @torch.no_grad()
    def explain(self, image: PIL.Image.Image, scientific_name: str, window: int = 64, stride: int = 32) -> dict:
        """Occlusion sensitivity: hide one patch at a time and measure how much the
        model's support for `scientific_name` drops. Patches that matter most are
        the parts of the photo the suggestion actually relied on."""
        sid = self.key_to_sid.get(scientific_name)
        if sid is None:
            raise KeyError(scientific_name)
        x = self.enc.preprocess(image.convert("RGB"))  # [3, 224, 224], normalised (0 = mean colour)
        size = x.shape[-1]
        positions = [(r, c) for r in range(0, size - window + 1, stride) for c in range(0, size - window + 1, stride)]
        batch = [x]
        for r, c in positions:
            m = x.clone()
            m[:, r:r + window, c:c + window] = 0.0
            batch.append(m)
        scores = []
        for i in range(0, len(batch), 16):
            chunk = torch.stack(batch[i:i + 16]).to(self.device)
            feats = F.normalize(self.enc.model.encode_image(chunk), dim=-1)
            sp = self._species_probs(self._probs(feats))
            cond = sp[:, sid] / sp.sum(dim=1).clamp_min(1e-12)
            scores.append(torch.log(cond.clamp_min(1e-9)))
        logp = torch.cat(scores).cpu()
        base, masked = logp[0], logp[1:]
        drop = (base - masked).clamp_min(0)

        heat = torch.zeros(size, size)
        count = torch.zeros(size, size)
        for (r, c), d in zip(positions, drop.tolist()):
            heat[r:r + window, c:c + window] += d
            count[r:r + window, c:c + window] += 1
        heat = heat / count.clamp_min(1)
        cells = 14
        grid = F.adaptive_avg_pool2d(heat[None, None], cells)[0, 0]
        lo, hi = grid.min(), grid.max()
        grid = (grid - lo) / (hi - lo) if hi > lo else torch.zeros_like(grid)
        return {
            "scientific_name": scientific_name,
            "grid": [[round(v, 3) for v in row] for row in grid.tolist()],
            "cells": cells,
            "base_score": round(float(base.exp()), 4),
        }

    def species_exists(self, scientific_name: str) -> bool:
        return scientific_name in self.key_to_sid
