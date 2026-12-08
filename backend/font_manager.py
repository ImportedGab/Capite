"""Font bundling and on-demand Google Fonts TTF caching for FFmpeg libass.

FFmpeg's ``ass`` filter only sees fonts installed on the host OS unless a
``fontsdir`` containing ``.ttf``/``.otf`` files is supplied. This module:

1. Ships bundled open-source fonts from ``backend/fonts/`` (including Fugaz One)
   so they work offline on Windows, macOS, Linux, and Docker.
2. Automatically fetches and caches ``.ttf`` weights from Google Fonts into
   ``backend/data/fonts/`` the first time a Google Font is burned into video.
3. Fails gracefully offline without ever aborting a caption render.
"""

from __future__ import annotations

import logging
import os
import re
import shutil
import threading
import urllib.request
from pathlib import Path

logger = logging.getLogger(__name__)

BUNDLED_FONTS_DIR = Path(__file__).parent / "fonts"
DEFAULT_CACHE_DIR = Path(__file__).parent / "data" / "fonts"

# Google Fonts CSS2 family specs for Capite's caption fonts.
# Using a legacy User-Agent returns direct .ttf URLs (supported by libass).
GOOGLE_FONT_SPECS: dict[str, str] = {
    "Fugaz One": "Fugaz+One",
    "Inter": "Inter:ital,wght@0,400;0,700;0,800;1,400;1,700",
    "Plus Jakarta Sans": "Plus+Jakarta+Sans:ital,wght@0,400;0,700;0,800;1,400;1,700",
    "Montserrat": "Montserrat:ital,wght@0,400;0,700;0,800;0,900;1,400;1,700",
    "Bebas Neue": "Bebas+Neue",
    "Bangers": "Bangers",
    "Syne": "Syne:wght@400;700;800",
    "Playfair Display": "Playfair+Display:ital,wght@0,400;0,700;1,400;1,700",
    "Cinzel": "Cinzel:wght@400;700;900",
    "Poppins": "Poppins:ital,wght@0,400;0,700;0,800;1,400;1,700",
    "Outfit": "Outfit:wght@400;700;800",
    "JetBrains Mono": "JetBrains+Mono:ital,wght@0,400;0,700;1,400;1,700",
    "Orbitron": "Orbitron:wght@500;700;900",
    "Rubik": "Rubik:ital,wght@0,400;0,700;0,800;1,400;1,700",
    "Space Grotesk": "Space+Grotesk:wght@400;700",
    "Anton": "Anton",
    "Permanent Marker": "Permanent+Marker",
}

_FONT_FILE_EXTS = (".ttf", ".otf")
_CSS_URL_TEMPLATE = "https://fonts.googleapis.com/css2?family={spec}&display=swap"
_TTF_USER_AGENT = "Mozilla/5.0 (compatible)"
_FONT_LOCK = threading.Lock()


def _normalize_slug(font_name: str) -> str:
    """Normalize a font family name into an alphanumeric lowercase slug."""
    return re.sub(r"[^a-z0-9]+", "", font_name.lower())


def _has_font_files(directory: Path) -> bool:
    if not directory.is_dir():
        return False
    return any(
        p.is_file() and p.suffix.lower() in _FONT_FILE_EXTS
        for p in directory.iterdir()
    )


def _dir_contains_family(directory: Path, font_name: str) -> bool:
    if not directory.is_dir():
        return False
    slug = _normalize_slug(font_name)
    if not slug:
        return False
    for entry in directory.iterdir():
        if entry.is_file() and entry.suffix.lower() in _FONT_FILE_EXTS:
            if _normalize_slug(entry.stem).startswith(slug):
                return True
    return False


def _sync_bundled_fonts(target_dir: Path) -> None:
    """Ensure every bundled font in backend/fonts/ is present in target_dir."""
    if not BUNDLED_FONTS_DIR.is_dir():
        return
    target_dir.mkdir(parents=True, exist_ok=True)
    for src in BUNDLED_FONTS_DIR.iterdir():
        if src.is_file() and src.suffix.lower() in _FONT_FILE_EXTS:
            dst = target_dir / src.name
            if not dst.exists():
                try:
                    shutil.copy2(src, dst)
                except OSError as exc:
                    logger.warning("Could not copy bundled font %s: %s", src.name, exc)


def _download_google_font(font_name: str, target_dir: Path, timeout: float = 10.0) -> bool:
    """Download TrueType font files for *font_name* from Google Fonts into *target_dir*."""
    spec = GOOGLE_FONT_SPECS.get(font_name)
    if not spec:
        return False

    css_url = _CSS_URL_TEMPLATE.format(spec=spec)
    try:
        req = urllib.request.Request(css_url, headers={"User-Agent": _TTF_USER_AGENT})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            css = resp.read().decode("utf-8", errors="ignore")
    except Exception as exc:  # noqa: BLE001
        logger.warning("Could not fetch Google Fonts CSS for %s: %s", font_name, exc)
        return False

    blocks = re.findall(r"@font-face\s*\{([^}]+)\}", css, flags=re.IGNORECASE)
    if not blocks:
        return False

    slug = _normalize_slug(font_name)
    target_dir.mkdir(parents=True, exist_ok=True)
    downloaded_any = False

    for idx, block in enumerate(blocks):
        url_match = re.search(r"url\((https://[^)]+\.(?:ttf|otf))\)", block, flags=re.IGNORECASE)
        if not url_match:
            continue
        font_url = url_match.group(1)
        style_match = re.search(r"font-style:\s*([a-z]+)", block, flags=re.IGNORECASE)
        weight_match = re.search(r"font-weight:\s*(\d+)", block, flags=re.IGNORECASE)
        style_part = style_match.group(1).lower() if style_match else "normal"
        weight_part = weight_match.group(1) if weight_match else str(400 + idx)
        ext = ".otf" if font_url.lower().endswith(".otf") else ".ttf"
        dest_path = target_dir / f"{slug}-{style_part}-{weight_part}{ext}"

        if dest_path.exists() and dest_path.stat().st_size > 0:
            downloaded_any = True
            continue

        tmp_path = target_dir / f".{dest_path.name}.tmp"
        try:
            font_req = urllib.request.Request(font_url, headers={"User-Agent": _TTF_USER_AGENT})
            with urllib.request.urlopen(font_req, timeout=timeout) as font_resp:
                data = font_resp.read()
            if data:
                tmp_path.write_bytes(data)
                os.replace(tmp_path, dest_path)
                downloaded_any = True
        except Exception as exc:  # noqa: BLE001
            logger.warning("Could not download font file %s: %s", font_url, exc)
            if tmp_path.exists():
                tmp_path.unlink(missing_ok=True)

    return downloaded_any


def extract_ass_font_names(ass_path: str) -> list[str]:
    """Extract unique Style Fontname values from an ASS subtitle file."""
    fonts: list[str] = []
    if not ass_path or not os.path.isfile(ass_path):
        return fonts
    try:
        with open(ass_path, "r", encoding="utf-8", errors="ignore") as fh:
            for line in fh:
                if line.startswith("Style:"):
                    # Style: Name,Fontname,Fontsize,...
                    parts = line.split(":", 1)[1].split(",")
                    if len(parts) >= 2:
                        font_name = parts[1].strip()
                        if font_name and font_name not in fonts:
                            fonts.append(font_name)
    except OSError:
        return fonts
    return fonts


def ensure_fonts_dir(
    font_names: list[str] | None = None,
    cache_dir: str | Path | None = None,
    *,
    allow_download: bool = True,
) -> str | None:
    """Return a directory path containing TTF/OTF fonts for FFmpeg libass.

    Bundled fonts from ``backend/fonts/`` are always synced into the resolved
    directory. Missing Google Fonts referenced by *font_names* are downloaded
    on demand into the cache directory when *allow_download* is True.
    """
    target = Path(cache_dir) if cache_dir is not None else DEFAULT_CACHE_DIR

    with _FONT_LOCK:
        _sync_bundled_fonts(target)

        disable_dl = os.environ.get("CAPITE_DISABLE_FONT_DOWNLOAD", "").lower() in ("1", "true", "yes")
        if allow_download and not disable_dl and font_names:
            for font_name in font_names:
                if font_name in GOOGLE_FONT_SPECS and not _dir_contains_family(target, font_name):
                    _download_google_font(font_name, target)

    if _has_font_files(target):
        return str(target)
    if _has_font_files(BUNDLED_FONTS_DIR):
        return str(BUNDLED_FONTS_DIR)
    return None


def resolve_fonts_dir_for_ass(
    ass_path: str,
    cache_dir: str | Path | None = None,
) -> str | None:
    """Inspect *ass_path* for referenced fonts and return a libass ``fontsdir``."""
    font_names = extract_ass_font_names(ass_path)
    return ensure_fonts_dir(font_names=font_names, cache_dir=cache_dir)
