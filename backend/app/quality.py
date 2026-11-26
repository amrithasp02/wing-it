"""Cheap photo checks that run before the model (no GPU needed).

They catch the common field problems from our user research (distant, blurry,
or badly exposed phone photos) so the UI can warn *before* the user taps
Identify, instead of failing afterwards.
"""
from __future__ import annotations

import numpy as np
import PIL.Image

MIN_SIDE = 160          # px; smaller than this rarely holds enough detail
BLUR_VAR = 35.0         # variance of the Laplacian on a 512px-wide copy
DARK_MEAN, BRIGHT_MEAN = 35, 225


def _laplacian_var(gray: np.ndarray) -> float:
    g = gray.astype(np.float32)
    lap = (-4 * g[1:-1, 1:-1] + g[:-2, 1:-1] + g[2:, 1:-1] + g[1:-1, :-2] + g[1:-1, 2:])
    return float(lap.var())


def assess(image: PIL.Image.Image) -> dict:
    w, h = image.size
    small = image.convert("L")
    if max(w, h) > 512:
        scale = 512 / max(w, h)
        small = small.resize((max(1, int(w * scale)), max(1, int(h * scale))))
    gray = np.asarray(small)
    sharpness = _laplacian_var(gray) if min(gray.shape) > 2 else 0.0
    brightness = float(gray.mean())

    issues = []
    if min(w, h) < MIN_SIDE:
        issues.append({"code": "small", "message": "This photo is very small, so fine details may be lost."})
    if sharpness < BLUR_VAR:
        issues.append({"code": "blurry", "message": "This photo looks blurry. Feather patterns and bill shape may be hard to see."})
    if brightness < DARK_MEAN:
        issues.append({"code": "dark", "message": "This photo is quite dark, so colors may be hard to judge."})
    elif brightness > BRIGHT_MEAN:
        issues.append({"code": "bright", "message": "This photo is very bright, so colors may look washed out."})

    return {
        "width": w,
        "height": h,
        "sharpness": round(sharpness, 1),
        "brightness": round(brightness, 1),
        "issues": issues,
        "ok": not issues,
    }
