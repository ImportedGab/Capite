"""Tests for Tagalog/Taglish Whisper presets, model resolution, and device detection."""

from unittest.mock import patch


def test_resolve_model_size_tiers():
    from transcription_presets import resolve_model_size

    assert resolve_model_size("turbo") == "large-v3-turbo"
    assert resolve_model_size("accurate") == "large-v3"
    assert resolve_model_size("fast") == "base"
    assert resolve_model_size("large-v3-turbo") == "large-v3-turbo"
    assert resolve_model_size("medium") == "medium"
    assert resolve_model_size(None, default="large-v3-turbo") == "large-v3-turbo"
    assert resolve_model_size("unknown-tier", default="large-v3-turbo") == "large-v3-turbo"


def test_normalize_transcription_language():
    from transcription_presets import normalize_transcription_language

    assert normalize_transcription_language(None) == "auto"
    assert normalize_transcription_language("") == "auto"
    assert normalize_transcription_language("auto") == "auto"
    assert normalize_transcription_language("taglish") == "taglish"
    assert normalize_transcription_language("tl-en") == "taglish"
    assert normalize_transcription_language("tl") == "tl"
    assert normalize_transcription_language("fil") == "tl"
    assert normalize_transcription_language("Tagalog") == "tl"
    assert normalize_transcription_language("Filipino") == "tl"
    assert normalize_transcription_language("en") == "en"
    assert normalize_transcription_language("ja") == "ja"
    assert normalize_transcription_language("invalid!!123") == "auto"


def test_build_transcribe_options_taglish():
    from transcription_presets import build_transcribe_options

    opts = build_transcribe_options("taglish", hotwords="Sige, lodi, Capite")
    assert opts["language"] == "tl"
    assert "Sige" in opts["initial_prompt"]
    assert opts["hotwords"] == "Sige, lodi, Capite"
    assert opts["beam_size"] == 5
    assert opts["condition_on_previous_text"] is False
    assert opts["word_timestamps"] is True
    assert opts["vad_filter"] is True
    assert opts["vad_parameters"]["min_silence_duration_ms"] == 450
    assert opts["repetition_penalty"] > 1.0
    assert opts["no_repeat_ngram_size"] == 3


def test_build_transcribe_options_pure_tagalog():
    from transcription_presets import build_transcribe_options

    opts = build_transcribe_options("tl")
    assert opts["language"] == "tl"
    assert "mag-ingat" in opts["initial_prompt"]
    assert "hotwords" not in opts


def test_build_transcribe_options_auto():
    from transcription_presets import build_transcribe_options

    opts = build_transcribe_options("auto")
    assert "language" not in opts
    assert "initial_prompt" not in opts
    assert opts["vad_filter"] is True


def test_detect_whisper_device_cpu_explicit():
    from transcription_presets import detect_whisper_device

    assert detect_whisper_device("cpu") == ("cpu", "int8")
    assert detect_whisper_device("cpu", "float32") == ("cpu", "float32")


def test_detect_whisper_device_fallback_when_no_cuda():
    from transcription_presets import detect_whisper_device

    with patch("transcription_presets._cuda_runtime_available", return_value=False):
        assert detect_whisper_device("auto") == ("cpu", "int8")
        assert detect_whisper_device("cuda") == ("cpu", "int8")
