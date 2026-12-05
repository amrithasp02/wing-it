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
│   ├── app/traits.py         species traits for species cards (AVONET, no model)
│   ├── app/species_traits.json   prebuilt AVONET table (~1.4 MB, committed)
│   ├── app/main.py           API
│   ├── scripts/build_bird_index.py       one-time bird label index
│   └── scripts/build_species_traits.py   rebuilds species_traits.json from AVONET
└── frontend/   Vite + React + TypeScript
    └── src/screens/          Identify, Result, Explore (clues/compare/choose), SpeciesCard, Review, Scrapbook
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
  --exclude "**/__pycache__/**" --exclude "**/.DS_Store" \
  --exclude "backend/data/avonet.xlsx"
```

- Make sure `backend/data/bird_index.npz` (18 MB) exists before uploading; `hf upload` handles large files without git-lfs.
  Without it, the Space rebuilds the index on every restart, which means a 2.7 GB download.
- Each upload triggers a rebuild (~5–10 min the first time; later builds reuse cached layers). Watch the **Logs** tab.
- The app is then at `https://<your-username>-wing-it.hf.space`. Use that direct link rather than the huggingface.co page,
  so the camera and location prompts aren't blocked by the embedding frame.
- Free Spaces go to sleep after 48 h without visits and take ~1 min to wake. Open the link a few minutes before a demo or study session.
- Expect ~0.5–1 s per identification and ~20–30 s for "Where the model looked" on the free CPU (measured ~25 s).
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

## Species facts

Species cards show size, diet, habitat, lifestyle, and migration from **AVONET**, an open dataset of traits for all ~11,000 bird species.
It covers 95.8% of the identifier's 11,131 bird labels and over 99% of the 500 birds most often observed on iNaturalist.
`GET /api/species/{scientific_name}?family=` returns a species' traits; passing the family lets renamed genera match (e.g. *Ardea ibis* → *Bubulcus ibis*).
Values are species-wide averages, and the UI words them that way ("usually", "often"). Sizes are compared with familiar birds by body mass.

`backend/app/species_traits.json` is prebuilt and committed. Rebuild it only when AVONET or the bird label set changes:

```bash
cd backend
pip install openpyxl                       # only needed for this script
python scripts/build_species_traits.py     # downloads AVONET (~21 MB) to backend/data/
```

## Data sources and credits

- **AVONET** species traits: Tobias, J.A. et al. (2022). AVONET: morphological, ecological and geographical data for all birds.
  *Ecology Letters* 25: 581–597. [doi:10.1111/ele.13898](https://doi.org/10.1111/ele.13898).
  Dataset: [doi:10.6084/m9.figshare.16586228](https://doi.org/10.6084/m9.figshare.16586228) (version 7).
- **BioCLIP 2** and **TreeOfLife-200M**: Imageomics Institute ([imageomics/bioclip-2](https://huggingface.co/imageomics/bioclip-2)).
- **iNaturalist**: reference photos (credited per photo), species search, and nearby observations, via the public API.
- **Field marks** in `frontend/src/lib/fieldmarks.ts` are written by Team Wing It.
