"""Tagalog, Taglish, and multilingual Whisper decoding presets & device management.

Centralizes:
- Windows/Linux CUDA runtime DLL discovery for pip-installed ``nvidia-cublas-cu12``
  and ``nvidia-cudnn-cu12`` packages so CTranslate2 uses available NVIDIA GPUs.
- Automatic GPU/CPU device & compute-type selection with safe CPU fallback.
- Model tier aliases (``fast``, ``turbo``, ``accurate``).
- Language-specific decoding prompts & VAD parameters tuned for Tagalog, Taglish
  code-switching, and fast-paced short-form video speech.
"""

from __future__ import annotations

import ctypes
import logging
import os
import site
import sys
from pathlib import Path

logger = logging.getLogger(__name__)

# User-friendly model aliases -> faster-whisper model names
MODEL_TIER_MAP: dict[str, str] = {
    "fast": "base",
    "base": "base",
    "small": "small",
    "medium": "medium",
    "turbo": "large-v3-turbo",
    "large-v3-turbo": "large-v3-turbo",
    "accurate": "large-v3",
    "large-v3": "large-v3",
}

DEFAULT_MODEL_SIZE = "large-v3-turbo"

# Carefully crafted natural prompts that anchor Tagalog orthography, enclitics,
# hyphenated affixes, and (for Taglish) natural Tagalog-English code-switching.
TAGLISH_INITIAL_PROMPT = (
    "Sige, let's check this out bro, grabe sobrang sulit nito! "
    "Okay lang naman kung medyo busy ka, basta i-try mo talaga 'to. "
    "Hindi ba parang ang ganda ng vibe? Tapos sabi niya, "
    "wait lang, mag-ingat ka ha, iba-iba kasi yung nangyayari."
)

TAGALOG_INITIAL_PROMPT = (
    "Sige, pakinggan natin ito nang mabuti. Grabe, sobrang ganda talaga nito, 'di ba? "
    "Huwag kang mag-alala, okay lang naman kahit medyo mahirap sa simula. "
    "Basta mag-ingat ka palagi at huwag kalimutan yung mga detalye, "
    "kasi iba-iba ang karanasan ng bawat isa. Opo, ganun po talaga."
)

# Short-form speech VAD parameters (tighter than Silero's 2000ms default so rapid
# cuts & pauses produce crisper segments and more accurate word timestamps).
SHORT_FORM_VAD_PARAMS: dict[str, float | int] = {
    "min_silence_duration_ms": 450,
    "speech_pad_ms": 250,
    "threshold": 0.45,
}

_REGISTERED_DLL_HANDLES: list[object] = []
_DLLS_REGISTERED = False


def resolve_model_size(
    requested: str | None,
    default: str | None = None,
) -> str:
    """Map a UI tier or Whisper model name to a valid faster-whisper model ID."""
    fallback = (
        default
        or os.environ.get("WHISPER_MODEL_SIZE")
        or DEFAULT_MODEL_SIZE
    ).strip().lower()
    fallback_resolved = MODEL_TIER_MAP.get(fallback, fallback or DEFAULT_MODEL_SIZE)

    if not requested:
        return fallback_resolved

    key = requested.strip().lower()
    return MODEL_TIER_MAP.get(key, fallback_resolved)


def normalize_transcription_language(raw: str | None) -> str:
    """Normalize a requested transcription language/mode value.

    Returns one of: ``"auto"``, ``"taglish"``, ``"tl"``, or an ISO language code.
    """
    if not raw:
        return "auto"
    val = raw.strip().lower()
    if val in ("", "auto", "auto-detect", "detect"):
        return "auto"
    if val in ("taglish", "tl-en", "fil-en", "tl_en", "fil_en"):
        return "taglish"
    if val in ("tl", "fil", "tagalog", "filipino"):
        return "tl"
    # Accept standard short ISO codes (e.g., "en", "es", "ja", "ko", "zh")
    if 2 <= len(val) <= 8 and all(ch.isalpha() or ch == "-" for ch in val):
        return val
    return "auto"


def register_cuda_dll_dirs() -> list[str]:
    """Register pip-installed NVIDIA CUDA DLL directories on Windows.

    Packages like ``nvidia-cublas-cu12`` and ``nvidia-cudnn-cu12`` install DLLs
    under ``<site-packages>/nvidia/*/bin``. Adding them via ``os.add_dll_directory``
    and ``PATH`` lets CTranslate2 load CUDA cleanly without a system CUDA Toolkit.
    """
    global _DLLS_REGISTERED
    added: list[str] = []
    if os.name != "nt":
        return added

    candidate_roots: list[Path] = []
    for sp in site.getsitepackages():
        candidate_roots.append(Path(sp) / "nvidia")
    candidate_roots.append(Path(sys.prefix) / "Lib" / "site-packages" / "nvidia")

    seen: set[str] = set()
    path_entries = os.environ.get("PATH", "").split(os.pathsep)

    for root in candidate_roots:
        if not root.is_dir():
            continue
        for sub in sorted(root.iterdir()):
            bin_dir = sub / "bin"
            if bin_dir.is_dir():
                bin_str = str(bin_dir.resolve())
                if bin_str in seen:
                    continue
                seen.add(bin_str)
                if hasattr(os, "add_dll_directory") and not _DLLS_REGISTERED:
                    try:
                        _REGISTERED_DLL_HANDLES.append(os.add_dll_directory(bin_str))
                    except OSError:
                        pass
                if bin_str not in path_entries:
                    path_entries.insert(0, bin_str)
                added.append(bin_str)

    if added:
        os.environ["PATH"] = os.pathsep.join(path_entries)
    _DLLS_REGISTERED = True
    return added


def _cuda_runtime_available() -> bool:
    """Return True if CTranslate2 sees a CUDA GPU and core cuBLAS/cuDNN libraries load."""
    register_cuda_dll_dirs()
    try:
        import ctranslate2

        if ctranslate2.get_cuda_device_count() <= 0:
            return False
    except Exception:  # noqa: BLE001
        return False

    if os.name == "nt":
        for dll_name in ("cublas64_12.dll", "cudnn_ops64_9.dll"):
            try:
                ctypes.WinDLL(dll_name)
            except OSError:
                return False
    return True


def detect_whisper_device(
    requested_device: str | None = None,
    requested_compute_type: str | None = None,
) -> tuple[str, str]:
    """Choose the best ``(device, compute_type)`` pair for faster-whisper.

    Defaults to ``cuda`` + ``int8_float16`` when an NVIDIA GPU with CUDA 12
    runtime libraries is available (fitting ``large-v3-turbo`` and ``large-v3``
    comfortably inside 6 GB VRAM), and falls back safely to ``cpu`` + ``int8``.
    """
    dev = (requested_device or os.environ.get("WHISPER_DEVICE") or "auto").strip().lower()
    comp = (requested_compute_type or os.environ.get("WHISPER_COMPUTE_TYPE") or "").strip().lower()

    if dev == "cpu":
        return "cpu", comp or "int8"

    if dev in ("auto", "cuda"):
        if _cuda_runtime_available():
            try:
                import ctranslate2

                supported = ctranslate2.get_supported_compute_types("cuda")
                if comp and comp in supported:
                    return "cuda", comp
                for preferred in ("int8_float16", "float16", "int8", "float32"):
                    if preferred in supported:
                        return "cuda", preferred
            except Exception:  # noqa: BLE001
                pass
            return "cuda", comp or "int8_float16"

        if dev == "cuda":
            logger.warning(
                "WHISPER_DEVICE=cuda requested, but CUDA runtime libraries were not found; "
                "falling back to CPU int8."
            )

    return "cpu", comp or "int8"


def build_transcribe_options(
    transcription_language: str | None = None,
    hotwords: str | None = None,
) -> dict:
    """Build keyword arguments for ``WhisperModel.transcribe()``.

    Tailors language lock, initial prompt, anti-hallucination thresholds, beam
    search, and short-form VAD parameters for Tagalog, Taglish, or general speech.
    """
    mode = normalize_transcription_language(transcription_language)

    opts: dict = {
        "word_timestamps": True,
        "vad_filter": True,
        "vad_parameters": dict(SHORT_FORM_VAD_PARAMS),
        "beam_size": 5,
        "best_of": 5,
        "condition_on_previous_text": False,
        "no_speech_threshold": 0.6,
        "log_prob_threshold": -1.0,
        "compression_ratio_threshold": 2.4,
        "hallucination_silence_threshold": 1.5,
    }

    if mode == "taglish":
        opts["language"] = "tl"
        opts["initial_prompt"] = TAGLISH_INITIAL_PROMPT
        opts["repetition_penalty"] = 1.1
        opts["no_repeat_ngram_size"] = 3
    elif mode == "tl":
        opts["language"] = "tl"
        opts["initial_prompt"] = TAGALOG_INITIAL_PROMPT
        opts["repetition_penalty"] = 1.1
        opts["no_repeat_ngram_size"] = 3
    elif mode != "auto":
        opts["language"] = mode

    cleaned_hotwords = " ".join((hotwords or "").split()).strip()
    if cleaned_hotwords:
        opts["hotwords"] = cleaned_hotwords[:500]

    return opts
