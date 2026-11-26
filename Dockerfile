# Wing It — single container for Hugging Face Spaces (Docker SDK, free CPU tier).
# Stage 1 builds the React frontend; stage 2 runs FastAPI + BioCLIP and serves it.

FROM node:22-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.11-slim
# Spaces run containers as uid 1000
RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    HF_HOME=/home/user/.cache/huggingface \
    PYTHONUNBUFFERED=1
WORKDIR /home/user/app

COPY --chown=user backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir --user torch torchvision --index-url https://download.pytorch.org/whl/cpu \
 && pip install --no-cache-dir --user -r backend/requirements.txt

# Bake the BioCLIP-2 weights (~1.7 GB) into the image so restarts don't re-download them.
RUN python -c "import open_clip; open_clip.create_model_from_pretrained('hf-hub:imageomics/bioclip-2')"

COPY --chown=user backend/ backend/
COPY --chown=user --from=web /web/dist frontend/dist

ENV WINGIT_STATIC=/home/user/app/frontend/dist \
    WINGIT_DEVICE=cpu \
    WINGIT_CORS=""
WORKDIR /home/user/app/backend
EXPOSE 7860
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "7860"]
