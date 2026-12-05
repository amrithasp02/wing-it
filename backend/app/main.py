"""Wing It API.

Run (from backend/):
    uvicorn app.main:app --host 0.0.0.0 --port 8000

Endpoints
    GET  /api/health                 model status (loading / ready / error)
    POST /api/quality   photos=...   fast photo checks, no model
    POST /api/identify  photos=...   1-4 photos of one bird -> result state + candidates
    POST /api/explain   photo, scientific_name -> occlusion heat-map grid
    GET  /api/species/{scientific_name}?family=  traits for a species card (AVONET; no model needed)

Photos are processed in memory and never written to disk or logged.

If WINGIT_STATIC points at a built frontend (frontend/dist), it is served at /
so the whole app runs from one URL (used for the Hugging Face Space).
"""
from __future__ import annotations

import io
import logging
import os
import threading
import time
from pathlib import Path

import PIL.Image
from PIL import ImageOps
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from . import quality, traits

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("wingit")

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
INDEX_PATH = Path(os.getenv("WINGIT_INDEX", DATA_DIR / "bird_index.npz"))
MAX_PHOTOS = 4
MAX_BYTES = 15 * 1024 * 1024

app = FastAPI(title="Wing It API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("WINGIT_CORS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)

_state: dict = {"status": "loading", "detail": "Starting up", "identifier": None}
_infer_lock = threading.Lock()  # one forward pass at a time keeps memory predictable


def _load_model() -> None:
    try:
        if not INDEX_PATH.exists():
            _state["detail"] = "Building bird index (first run downloads ~2.7 GB)"
            from scripts.build_bird_index import build  # noqa: WPS433
            INDEX_PATH.parent.mkdir(parents=True, exist_ok=True)
            build(INDEX_PATH)
        _state["detail"] = "Loading BioCLIP model (first run downloads ~1.7 GB)"
        from .identifier import BirdIdentifier
        t0 = time.time()
        ident = BirdIdentifier(INDEX_PATH)
        _state.update(identifier=ident, status="ready", detail=f"Loaded in {time.time() - t0:.0f}s")
    except Exception as exc:  # surfaced through /api/health
        log.exception("Model failed to load")
        _state.update(status="error", detail=str(exc))


@app.on_event("startup")
def _startup() -> None:
    threading.Thread(target=_load_model, daemon=True).start()


def _require_model():
    ident = _state["identifier"]
    if ident is None:
        raise HTTPException(503, detail={"status": _state["status"], "message": _state["detail"]})
    return ident


async def _read_image(upload: UploadFile) -> PIL.Image.Image:
    raw = await upload.read()
    if len(raw) > MAX_BYTES:
        raise HTTPException(413, "Photo is larger than 15 MB")
    try:
        img = PIL.Image.open(io.BytesIO(raw))
        img = ImageOps.exif_transpose(img)  # respect phone orientation
        return img.convert("RGB")
    except Exception:
        raise HTTPException(400, "That file doesn't look like a photo we can read")


async def _read_many(photos: list[UploadFile]) -> list[PIL.Image.Image]:
    if not photos:
        raise HTTPException(400, "Add at least one photo")
    if len(photos) > MAX_PHOTOS:
        raise HTTPException(400, f"Use up to {MAX_PHOTOS} photos of the same bird")
    return [await _read_image(p) for p in photos]


@app.get("/api/health")
def health() -> dict:
    ident = _state["identifier"]
    return {
        "status": _state["status"],
        "detail": _state["detail"],
        "model": ident.model_str.replace("hf-hub:", "") if ident else None,
        "device": ident.device if ident else None,
        "species": len(ident.species) if ident else None,
    }


@app.post("/api/quality")
async def check_quality(photos: list[UploadFile] = File(...)) -> dict:
    images = await _read_many(photos)
    return {"photos": [quality.assess(im) for im in images]}


@app.post("/api/identify")
async def identify(photos: list[UploadFile] = File(...)) -> dict:
    ident = _require_model()
    images = await _read_many(photos)
    t0 = time.time()
    with _infer_lock:
        result = ident.identify(images)
    result["quality"] = [quality.assess(im) for im in images]
    result["elapsed_ms"] = int((time.time() - t0) * 1000)
    log.info("identify: %s top=%s (%.2f) in %dms", result["status"],
             result["candidates"][0]["scientific_name"], result["candidates"][0]["score"], result["elapsed_ms"])
    return result


@app.post("/api/explain")
async def explain(photo: UploadFile = File(...), scientific_name: str = Form(...)) -> dict:
    ident = _require_model()
    if not ident.species_exists(scientific_name):
        raise HTTPException(404, f"Unknown species: {scientific_name}")
    image = await _read_image(photo)
    t0 = time.time()
    with _infer_lock:
        result = ident.explain(image, scientific_name)
    result["elapsed_ms"] = int((time.time() - t0) * 1000)
    return result


@app.get("/api/species/{scientific_name}")
def species(scientific_name: str, family: str | None = None) -> dict:
    found = traits.lookup(scientific_name, family)
    if found is None:
        raise HTTPException(404, f"No trait data for: {scientific_name}")
    return {"scientific_name": scientific_name, "traits": found, "source": "AVONET", "citation": traits.citation()}


# Serve the built frontend last so /api/* routes take precedence.
_static = os.getenv("WINGIT_STATIC")
if _static and Path(_static).is_dir():
    app.mount("/", StaticFiles(directory=_static, html=True), name="frontend")
