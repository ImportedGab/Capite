"""Tests for backend font bundling and ASS fontsdir resolution."""

import os
from pathlib import Path
from unittest.mock import patch


def test_bundled_fugaz_one_exists():
    from font_manager import BUNDLED_FONTS_DIR

    ttf = BUNDLED_FONTS_DIR / "FugazOne-Regular.ttf"
    assert ttf.is_file()
    assert ttf.stat().st_size > 10_000


def test_ensure_fonts_dir_syncs_bundled_without_network(tmp_path):
    from font_manager import ensure_fonts_dir

    with patch("font_manager._download_google_font") as mock_dl:
        resolved = ensure_fonts_dir(
            font_names=["Fugaz One"],
            cache_dir=tmp_path,
            allow_download=True,
        )
        assert resolved == str(tmp_path)
        assert (tmp_path / "FugazOne-Regular.ttf").is_file()
        # Bundled font already satisfies "Fugaz One", so no network download occurs.
        mock_dl.assert_not_called()


def test_extract_ass_font_names(tmp_path):
    from font_manager import extract_ass_font_names

    ass_file = tmp_path / "sample.ass"
    ass_file.write_text(
        "[V4+ Styles]\n"
        "Format: Name, Fontname, Fontsize\n"
        "Style: Default,Fugaz One,118\n"
        "Style: Alt,Montserrat,105\n",
        encoding="utf-8",
    )
    assert extract_ass_font_names(str(ass_file)) == ["Fugaz One", "Montserrat"]


def test_resolve_fonts_dir_for_ass_returns_usable_dir(tmp_path):
    from font_manager import resolve_fonts_dir_for_ass

    ass_file = tmp_path / "fugaz.ass"
    ass_file.write_text(
        "[V4+ Styles]\nStyle: Default,Fugaz One,118\n",
        encoding="utf-8",
    )
    cache_dir = tmp_path / "font_cache"
    resolved = resolve_fonts_dir_for_ass(str(ass_file), cache_dir=cache_dir)
    assert resolved is not None
    assert os.path.isdir(resolved)
    assert (Path(resolved) / "FugazOne-Regular.ttf").is_file()
