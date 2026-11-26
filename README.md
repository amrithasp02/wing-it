---
title: Wing It
emoji: 🐦
colorFrom: green
colorTo: yellow
sdk: docker
app_port: 7860
pinned: false
short_description: AI-assisted bird ID with BioCLIP 2
---

# Wing It: AI-assisted birdwatching

Stage 3 working system for Team Wing It (HAIS F26). It's a mobile-first web app that identifies birds from photos with **BioCLIP 2**. It is honest about uncertainty, helps you learn field marks, and keeps a private scrapbook.

```
wing-it/
├── backend/    FastAPI + BioCLIP 2 (pybioclip / open_clip)
│   ├── app/identifier.py     model, decision rule, occlusion explanations
│   ├── app/quality.py        blur / size / exposure checks (no model)
│   ├── app/main.py           API
│   └── scripts/build_bird_index.py   one-time bird label index
└── frontend/   Vite + React + TypeScript
    └── src/screens/          Identify, Result, Explore (clues/compare/choose), Scrapbook
```

## Run it

**1. Backend** (first start downloads about 4.4 GB: 1.7 GB of model weights plus 2.7 GB of TreeOfLife embeddings, which are then filtered to an 18 MB bird index)

```bash
cd backend
conda env create -f environment.yml
conda activate wingit
uvicorn app.main:app --host 0.0.0.0 --port 8000
# wait for: "Ready: 11131 bird species"   (check http://localhost:8000/api/health)
```

Tip: share `backend/data/bird_index.npz` with teammates so they can skip the 2.7 GB embeddings download.
It runs on Apple Silicon (MPS), CUDA, or CPU. Set `WINGIT_DEVICE=cpu` to force CPU.

**2. Frontend**

```bash
cd frontend
npm install
npm run dev            # http://localhost:5173 (proxies /api to :8000)
npm run dev -- --host  # to open it on a phone on the same Wi-Fi
```

On a phone over plain `http://<laptop-ip>:5173`, camera upload works, but browsers block geolocation, so "seen near you" needs HTTPS or localhost.

## Deploy to Hugging Face Spaces (free CPU)

The `Dockerfile` builds the frontend and runs the backend in one container. FastAPI serves the app at `/`.
The YAML block at the top of this README is the Space configuration (Docker SDK, port 7860).

One-time setup:

```bash
conda activate wingit
hf auth login                       # paste a token with "write" access (huggingface.co/settings/tokens)
hf repos create <your-username>/wing-it --repo-type space --space-sdk docker --flavor cpu-basic
```

Deploy, and redeploy after every change, from the repo root:

```bash
hf upload <your-username>/wing-it . . --repo-type space --commit-message "Update app" \
  --exclude "**/node_modules/**" --exclude "frontend/dist/**" \
  --exclude "**/__pycache__/**" --exclude "**/.DS_Store"
```

- Make sure `backend/data/bird_index.npz` (18 MB) exists before uploading; `hf upload` handles large files without git-lfs.
  Without it, the Space rebuilds the index on every restart, which means a 2.7 GB download.
- Each upload triggers a rebuild (~5–10 min the first time; later builds reuse cached layers). Watch the **Logs** tab.
- The app is then at `https://<your-username>-wing-it.hf.space`. Use that direct link rather than the huggingface.co page,
  so the camera and location prompts aren't blocked by the embedding frame.
- Free Spaces go to sleep after 48 h without visits and take ~1 min to wake. Open the link a few minutes before a demo or study session.
- Expect ~0.5–1 s per identification and ~7–15 s for "Where the model looked" on the free CPU.
- Space visibility (public or private) is set in the Space settings. Sightings stay in each visitor's own browser.

## How the AI works

1. Photos are resized on the device and EXIF is stripped, including GPS. One to four photos of the same bird are encoded with BioCLIP 2, and their embeddings are averaged.
2. The embedding is scored against every **bird species in TreeOfLife (11,131)**, plus a contrast set of ~3,000 non-bird organisms and a few scenery prompts.
3. **Is there a bird?** We take a softmax over *group-averaged* scores (birds vs. mammals vs. plants vs. scenery …), so the many bird labels can't out-vote the rest.
4. **Which bird?** A softmax over the bird labels only gives the top 5 candidates, plus a genus-level fallback.
5. A decision rule maps this to a UI state (thresholds can be changed with `WINGIT_*` env vars in `identifier.py`):

| state | rule (defaults) | UI |
|---|---|---|
| `confident` | top ≥ 0.60 and lead over #2 ≥ 0.30 | Likely match, review before saving |
| `uncertain` | top ≥ 0.12 | 2–3 possible matches, compare / choose |
| `low_detail` | top < 0.12 | Not enough detail, with next steps |
| `no_bird` | P(bird) < 0.50 | We couldn't find a bird, with next steps |

6. **"Where the model looked"** uses occlusion sensitivity. We hide 64-px patches of the 224-px input and measure how much the chosen species' probability drops (~3 s on MPS). This is a faithful view of what the model relied on, not a generic saliency guess.

Match strengths are softmax scores, not calibrated probabilities. The UI labels them "Strong / Good / Possible / Weak match" and never presents them as certainty.

## Features → requirements (Stage 1 & 2)

| Feature | Requirement / feedback |
|---|---|
| Photo or camera capture → result in ~1 s, multi-photo support | FR1, UX1; Stage 2 "camera option", "multiple photos" |
| Match-strength meter + bands; every candidate shows a photo and % | FR3, UX3; Stage 2 "confidence scores" |
| Uncertain → possible matches, compare side by side (eye-exam style), all selectable | FR2, FR3; Stage 2 "make both selectable", "optometrist-style" |
| "Why this bird?": occlusion heat map, field-mark checklist, look-alike tips, reference photo | FR2, UX2, UX5; "highlights on the photo" (P1, P3) |
| Choose ID yourself: thumbnails, descriptions, photo stays visible, search all birds | FR3; Stage 2 change-ID redesign, type your own ID |
| Pre-identify photo check (blurry / small / dark) with tips | UX4; heuristic 1.5 error prevention |
| No-bird / low-detail states in error color with next steps ("I can see it when zoomed in") | UX4; heuristic 1.9; Stage 2 zoom-in edge case |
| Analyzing screen; offline / warming-up errors; **Save for later** → identify from scrapbook | UX6, FR7; heuristic 1.1 |
| Optional **Quiz me first** mode, with quiz record in the scrapbook | UX5; Stage 2 "make learning more visible" |
| Opt-in "Seen near you" (iNaturalist, location rounded to ~10 km, never stored) | FR5, UX7 |
| Scrapbook: on-device only, filters, quick favorite, edit with photo visible, delete with confirm | FR4, UX7; heuristics 1.3, 1.6, 1.7 |
| Every sighting records *how* it was named (AI confirmed / chosen by you / unidentified) | UX3, agency |
| Help sheet / model card: what the AI can and can't do, data use | heuristic 1.10, UX2 |
| One term, "sighting", throughout; toasts instead of confirmation screens | heuristics 1.2, 1.8 |

## Known limitations (good material for the evaluation and reflection)

- BioCLIP doesn't use location or date, so it can suggest birds from other continents. "Seen near you" adds that context but doesn't change rankings.
- Thresholds were set by hand on a few test images. Tune them with real participant photos.
- Field marks cover ~55 common North American species. For other species, the app shows the iNaturalist / Wikipedia summary instead.
- Photos only, no audio (FR6 stretch).
- Reference photos and search need internet access (iNaturalist API). Identification needs the backend.
