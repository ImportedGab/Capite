"""Caption job processing pipeline.

Runs the full video captioning workflow:
  1. Probe video for dimensions and duration (ffprobe)
  2. Transcribe audio with word-level timestamps (faster-whisper)
  3. Generate ASS subtitle file
  4. Burn subtitles into video (ffmpeg)
  5. Clean up temp files and mark job completed
"""

import gc
import json
import logging
import os
import shutil
import subprocess
import tempfile
import threading
import time

import transcript_postprocess
import transcription_presets

logger = logging.getLogger(__name__)

# Default Whisper runtime settings; read dynamically so .env / runtime overrides apply.
_WHISPER_CPU_THREADS = int(os.environ.get("WHISPER_CPU_THREADS", "8"))
_VIDEO_ENCODER = os.environ.get("CAPITE_VIDEO_ENCODER", "auto").lower()

_whisper_model_lock = threading.Lock()
_whisper_model_cache = None
_whisper_model_key: tuple[str, str, str] | None = None


def _get_whisper_model(model_size: str | None = None):
    """Return a cached faster-whisper WhisperModel instance (single-slot VRAM-safe cache)."""
    global _whisper_model_cache, _whisper_model_key

    resolved_size = transcription_presets.resolve_model_size(model_size)
    device, compute_type = transcription_presets.detect_whisper_device()
    desired_key = (resolved_size, device, compute_type)

    if _whisper_model_cache is None or _whisper_model_key != desired_key:
        with _whisper_model_lock:
            if _whisper_model_cache is None or _whisper_model_key != desired_key:
                # Release previous model before loading a new one so 6 GB GPUs never OOM
                if _whisper_model_cache is not None:
                    _whisper_model_cache = None
                    _whisper_model_key = None
                    gc.collect()

                # Avoid hf-xet stalls on Windows when fetching large model.bin weights
                os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
                from faster_whisper import WhisperModel  # type: ignore[import]

                logger.info(
                    "Loading Whisper model=%s on device=%s (compute_type=%s)",
                    resolved_size,
                    device,
                    compute_type,
                )
                try:
                    _whisper_model_cache = WhisperModel(
                        resolved_size,
                        device=device,
                        compute_type=compute_type,
                        cpu_threads=_WHISPER_CPU_THREADS,
                    )
                    _whisper_model_key = desired_key
                except Exception as exc:  # noqa: BLE001
                    if device == "cuda":
                        logger.warning(
                            "CUDA WhisperModel init failed (%s); falling back to CPU int8",
                            exc,
                        )
                        _whisper_model_cache = WhisperModel(
                            resolved_size,
                            device="cpu",
                            compute_type="int8",
                            cpu_threads=_WHISPER_CPU_THREADS,
                        )
                        _whisper_model_key = (resolved_size, "cpu", "int8")
                    else:
                        raise
    return _whisper_model_cache


# ---------------------------------------------------------------------------
# Low-level helpers (each independently mockable)
# ---------------------------------------------------------------------------

def probe_video(video_path: str) -> tuple[int, int, float]:
    """Return (width, height, duration_seconds) for *video_path* via ffprobe.

    Raises:
        RuntimeError: if ffprobe is not installed or returns a non-zero exit code.
        ValueError: if the probe output cannot be parsed.
    """
    cmd = [
        "ffprobe",
        "-v", "quiet",
        "-print_format", "json",
        "-show_streams",
        video_path,
    ]
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, check=True)
    except FileNotFoundError as exc:
        raise RuntimeError("ffprobe not found; please install ffmpeg") from exc
    except subprocess.CalledProcessError as exc:
        raise RuntimeError(f"ffprobe failed: {exc.stderr.strip()}") from exc

    data = json.loads(result.stdout)
    video_stream = next(
        (s for s in data.get("streams", []) if s.get("codec_type") == "video"),
        None,
    )
    if video_stream is None:
        raise ValueError(f"No video stream found in {video_path!r}")

    width = int(video_stream["width"])
    height = int(video_stream["height"])

    # Duration may live on the stream or the container (format) level.
    duration_str = video_stream.get("duration") or data.get("format", {}).get("duration")
    if duration_str is None:
        raise ValueError(f"Could not determine duration of {video_path!r}")
    duration = float(duration_str)

    return width, height, duration


def preprocess_audio_for_whisper(video_path: str) -> str | None:
    """Extract a clean 16 kHz mono speech-normalized WAV for Whisper transcription.

    Applies gentle high-pass/low-pass speech band filtering and dynamic audio
    normalization to clarify voiceovers over background music without touching
    the original video file. Returns temp WAV path, or ``None`` on fallback.
    """
    enabled = os.environ.get("CAPITE_AUDIO_PREPROCESS", "true").strip().lower()
    if enabled in ("0", "false", "no", "off"):
        return None
    if not video_path or not os.path.isfile(video_path):
        return None

    fd, wav_path = tempfile.mkstemp(prefix="capite_stt_", suffix=".wav")
    os.close(fd)

    cmd = [
        "ffmpeg",
        "-y",
        "-i", video_path,
        "-vn",
        "-ac", "1",
        "-ar", "16000",
        "-af", "highpass=f=80,lowpass=f=7600,dynaudnorm=f=150:g=15",
        "-c:a", "pcm_s16le",
        wav_path,
    ]
    try:
        subprocess.run(cmd, capture_output=True, text=True, check=True)
        if os.path.isfile(wav_path) and os.path.getsize(wav_path) > 1000:
            return wav_path
    except Exception as exc:  # noqa: BLE001
        logger.debug("Audio preprocessing skipped, using original source: %s", exc)

    if os.path.exists(wav_path):
        try:
            os.unlink(wav_path)
        except OSError:
            pass
    return None


def transcribe_audio(
    video_path: str,
    *,
    transcription_language: str | None = None,
    whisper_model: str | None = None,
    hotwords: str | None = None,
) -> dict:
    """Transcribe *video_path* using faster-whisper with word-level timestamps.

    Supports explicit language / Taglish presets, custom vocabulary ``hotwords``,
    selectable Whisper model sizes, speech audio preprocessing, and Tagalog
    post-processing (hallucination filtering & fragmented token merging).

    Returns a dict with keys:
        language  (str)   – detected or forced language code, e.g. "tl", "en"
        segments  (list)  – list of segment dicts, each containing:
            start, end, text, words (list of word dicts with start/end/word)
    """
    model = _get_whisper_model(whisper_model)
    transcribe_opts = transcription_presets.build_transcribe_options(
        transcription_language=transcription_language,
        hotwords=hotwords,
    )

    preprocessed_wav = preprocess_audio_for_whisper(video_path)
    audio_input = preprocessed_wav or video_path

    try:
        segments_iter, info = model.transcribe(audio_input, **transcribe_opts)

        raw_segments = []
        for seg in segments_iter:
            words = []
            for w in (seg.words or []):
                words.append({"word": w.word, "start": w.start, "end": w.end})
            raw_segments.append({
                "start": seg.start,
                "end": seg.end,
                "text": seg.text.strip(),
                "words": words,
                "no_speech_prob": getattr(seg, "no_speech_prob", None),
                "avg_logprob": getattr(seg, "avg_logprob", None),
            })
    finally:
        if preprocessed_wav and os.path.exists(preprocessed_wav):
            try:
                os.unlink(preprocessed_wav)
            except OSError:
                pass

    cleaned_segments = transcript_postprocess.clean_transcript_segments(raw_segments)
    detected_lang = getattr(info, "language", None) or transcribe_opts.get("language") or "en"

    return {
        "language": detected_lang,
        "segments": cleaned_segments,
    }


def generate_ass_from_transcript(
    transcript: dict,
    duration: float,
    output_path: str,
    caption_style: str,
    caption_position: int,
    language: str,
    video_width: int,
    video_height: int,
    custom_font: str | None = None,
    font_weight: str | None = None,
    weight_transition: str = "none",
    primary_color: str | None = None,
    highlight_color: str | None = None,
    outline_color: str | None = None,
    background_color: str | None = None,
    font_style: str | None = None,
    text_casing: str | None = None,
    font_size: int | None = None,
    caption_mode: str | None = None,
    outline_size: float | None = None,
    multi_color: bool = False,
) -> bool:
    """Generate an ASS subtitle file from a transcript dict.

    This is a thin wrapper around ``subtitles.generate_ass()``.
    Returns True on success.
    """
    import subtitles

    return subtitles.generate_ass(
        transcript,
        0,
        duration,
        output_path,
        caption_style=caption_style,
        caption_position=caption_position,
        language=language,
        video_width=video_width,
        video_height=video_height,
        custom_font=custom_font,
        font_weight=font_weight,
        weight_transition=weight_transition,
        primary_color=primary_color,
        highlight_color=highlight_color,
        outline_color=outline_color,
        background_color=background_color,
        font_style=font_style,
        text_casing=text_casing,
        font_size=font_size,
        caption_mode=caption_mode,
        outline_size=outline_size,
        multi_color=multi_color,
    )


def _escape_ffmpeg_filter_path(path: str) -> str:
    """Escape a file path for use inside an ffmpeg filter-graph expression.

    FFmpeg's filter-graph parser treats ``\\``, ``'``, ``:``, ``;``, ``[``,
    ``]``, and ``,`` as metacharacters.  Each must be backslash-escaped so
    the literal path is preserved.
    """
    for ch in ("\\", "'", ":", ";", "[", "]", ","):
        path = path.replace(ch, f"\\{ch}")
    return path


def _check_ass_filter_available() -> None:
    """Raise ``RuntimeError`` if ffmpeg was built without the *ass* filter.

    This typically happens when the Homebrew ffmpeg formula does not link
    against **libass** (``--enable-libass``).
    """
    try:
        result = subprocess.run(
            ["ffmpeg", "-hide_banner", "-h", "filter=ass"],
            capture_output=True, text=True, check=False,
        )
        if "Unknown filter" in result.stdout or "Unknown filter" in result.stderr:
            raise RuntimeError(
                "ffmpeg was built without libass support — the 'ass' subtitle "
                "filter is unavailable.  On macOS run:\n"
                "  brew reinstall ffmpeg --with-libass   # or\n"
                "  brew tap homebrew-ffmpeg/ffmpeg && "
                "brew install homebrew-ffmpeg/ffmpeg/ffmpeg --with-libass\n"
                "to rebuild ffmpeg with subtitle burn-in support."
            )
    except FileNotFoundError as exc:
        raise RuntimeError("ffmpeg not found; please install ffmpeg") from exc


def burn_subtitles(
    video_path: str,
    ass_path: str,
    output_path: str,
    *,
    emoji_track_path: str | None = None,
    emoji_y_pos: int | None = None,
    fonts_dir: str | None = None,
) -> bool:
    """Burn ASS subtitles (and optional single-track RGBA emoji overlay) into *video_path*.

    Always normalizes input to ``yuv420p`` before ``ass`` / ``overlay`` so ``yuvj420p``
    full-range sources never clip or double vertically under ``h264_nvenc``.
    """
    _check_ass_filter_available()

    resolved_fonts_dir = fonts_dir
    if resolved_fonts_dir is None:
        import font_manager

        resolved_fonts_dir = font_manager.resolve_fonts_dir_for_ass(ass_path)

    escaped_ass = _escape_ffmpeg_filter_path(ass_path)
    if resolved_fonts_dir and os.path.isdir(resolved_fonts_dir):
        escaped_fonts = _escape_ffmpeg_filter_path(resolved_fonts_dir)
        ass_filter = f"ass='{escaped_ass}':fontsdir='{escaped_fonts}'"
    else:
        ass_filter = f"ass='{escaped_ass}'"

    if emoji_track_path and os.path.isfile(emoji_track_path):
        y_val = emoji_y_pos if emoji_y_pos is not None else 1200
        base_cmd = [
            "ffmpeg",
            "-y",
            "-i", video_path,
            "-i", emoji_track_path,
            "-filter_complex",
            (
                f"[0:v]format=yuv420p,{ass_filter}[vsub];"
                f"[vsub][1:v]overlay=x=(W-w)/2:y={y_val}:format=auto:eof_action=pass:shortest=0[vout]"
            ),
            "-map", "[vout]",
            "-map", "0:a?",
        ]
    else:
        base_cmd = [
            "ffmpeg",
            "-y",
            "-i", video_path,
            "-vf", f"format=yuv420p,{ass_filter}",
        ]

    nvenc_cmd = base_cmd + [
        "-c:v", "h264_nvenc",
        "-preset", "p4",
        "-cq", "19",
        "-pix_fmt", "yuv420p",
        "-c:a", "copy",
        output_path,
    ]
    cpu_cmd = base_cmd + [
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-crf", "18",
        "-pix_fmt", "yuv420p",
        "-c:a", "copy",
        output_path,
    ]

    if _VIDEO_ENCODER != "cpu":
        try:
            subprocess.run(nvenc_cmd, capture_output=True, text=True, check=True)
            return True
        except FileNotFoundError as exc:
            raise RuntimeError("ffmpeg not found; please install ffmpeg") from exc
        except subprocess.CalledProcessError as exc:
            logger.warning("h264_nvenc failed, falling back to libx264: %s", exc.stderr[-200:])

    try:
        result = subprocess.run(cpu_cmd, capture_output=True, text=True, check=True)
    except FileNotFoundError as exc:
        raise RuntimeError("ffmpeg not found; please install ffmpeg") from exc
    except subprocess.CalledProcessError as exc:
        raise RuntimeError(f"ffmpeg failed: {exc.stderr[-500:]}") from exc

    _ = result  # success
    return True


def _prepare_emoji_overlay(
    transcript: dict,
    duration: float,
    data_dir: str,
    track_dir: str,
    auto_emojis: str | bool | None,
    caption_position: int,
    video_height: int,
    font_size: int | None,
    caption_mode: str | None = None,
) -> tuple[str | None, int | None]:
    """Build single 30fps animated RGBA .mov overlay track for full-color moving emojis."""
    mode = (
        "above"
        if auto_emojis is True
        else (str(auto_emojis).lower() if auto_emojis else "off")
    )
    if mode not in ("above", "below"):
        return None, None

    import emoji_overlay

    size_mult = max(0.5, min(2.0, (font_size or 100) / 100.0))
    emoji_px = max(56, min(176, int(video_height * 0.062 * size_mult)))
    emoji_px -= emoji_px % 2  # keep even dimensions

    cache_dir = os.path.join(data_dir, "emoji_cache")
    cues = emoji_overlay.extract_emoji_cues(transcript, cache_dir)
    if not cues:
        return None, None

    track_path = os.path.join(track_dir, "emoji_track.mov")
    built, canvas_px = emoji_overlay.build_animated_emoji_track(
        cues, duration, track_path, emoji_px
    )
    if not built or canvas_px <= 0:
        return None, None

    baseline_y = int(video_height * (1.0 - caption_position / 100.0))
    is_single_word = (caption_mode or "phrase").lower() == "word"
    pad = (canvas_px - emoji_px) // 2
    if mode == "below":
        y_pos = min(video_height - canvas_px - 10, baseline_y + int(emoji_px * 0.25) - pad)
    else:
        above_mult = 2.15 if is_single_word else 3.10
        y_pos = max(10, baseline_y - int(emoji_px * above_mult) - pad)
    return built, y_pos


# ---------------------------------------------------------------------------
# Main pipeline
# ---------------------------------------------------------------------------

def process_caption_job(
    storage,
    job_id: str,
    video_path: str,
    caption_style: str,
    caption_position: int,
    data_dir: str,
    custom_font: str | None = None,
    font_weight: str | None = None,
    weight_transition: str = "none",
    primary_color: str | None = None,
    highlight_color: str | None = None,
    outline_color: str | None = None,
    background_color: str | None = None,
    font_style: str | None = None,
    text_casing: str | None = None,
    font_size: int | None = None,
    caption_mode: str | None = None,
    outline_size: float | None = None,
    auto_emojis: str | None = None,
    multi_color: bool = False,
    transcription_language: str | None = None,
    whisper_model: str | None = None,
    hotwords: str | None = None,
) -> None:
    """Run the full captioning pipeline for a job.

    Progress milestones:
        5   – job started, probing video
        40  – transcription complete
        50  – ASS file generated
        90  – subtitles burned into video
        100 – completed

    All exceptions are caught; on failure the job is marked "failed" with the
    exception message stored in ``error_message``.
    """
    # Derived paths
    ass_path = os.path.join(data_dir, "temp", job_id, "subtitles.ass")
    output_dir = os.path.join(data_dir, "output", job_id)
    output_path = os.path.join(output_dir, "captioned.mp4")

    start_time = time.time()

    try:
        # ------------------------------------------------------------------
        # Phase 1: probe
        # ------------------------------------------------------------------
        storage.update_status(
            job_id,
            status="processing",
            phase="transcribing",
            progress=5,
        )

        width, height, duration = probe_video(video_path)
        storage.update_status(job_id, duration=duration)

        # ------------------------------------------------------------------
        # Phase 2: transcribe
        # ------------------------------------------------------------------
        if transcription_language or whisper_model or hotwords:
            transcript = transcribe_audio(
                video_path,
                transcription_language=transcription_language,
                whisper_model=whisper_model,
                hotwords=hotwords,
            )
        else:
            transcript = transcribe_audio(video_path)
        language = transcript.get("language", "en")
        storage.update_status(job_id, language=language, progress=40, transcript=transcript)

        # Persist transcript in output dir
        os.makedirs(output_dir, exist_ok=True)
        transcript_json_path = os.path.join(output_dir, "transcript.json")
        try:
            with open(transcript_json_path, "w", encoding="utf-8") as fh:
                json.dump(transcript, fh, indent=2, ensure_ascii=False)
        except Exception as exc:  # noqa: BLE001
            logger.warning("Could not write transcript.json: %s", exc)

        # ------------------------------------------------------------------
        # Phase 3: generate ASS
        # ------------------------------------------------------------------
        storage.update_status(job_id, phase="burning", progress=50)

        os.makedirs(os.path.dirname(ass_path), exist_ok=True)
        generate_ass_from_transcript(
            transcript=transcript,
            duration=duration,
            output_path=ass_path,
            caption_style=caption_style,
            caption_position=caption_position,
            language=language,
            video_width=width,
            video_height=height,
            custom_font=custom_font,
            font_weight=font_weight,
            weight_transition=weight_transition,
            primary_color=primary_color,
            highlight_color=highlight_color,
            outline_color=outline_color,
            background_color=background_color,
            font_style=font_style,
            text_casing=text_casing,
            font_size=font_size,
            caption_mode=caption_mode,
            outline_size=outline_size,
            multi_color=multi_color,
        )

        # Also persist ASS file in output dir for downloading/exporting
        permanent_ass_path = os.path.join(output_dir, "subtitles.ass")
        try:
            shutil.copyfile(ass_path, permanent_ass_path)
        except Exception as exc:  # noqa: BLE001
            logger.warning("Could not copy subtitles.ass to output dir: %s", exc)

        # ------------------------------------------------------------------
        # Phase 4: burn subtitles
        # ------------------------------------------------------------------
        storage.update_status(job_id, phase="finalizing", progress=90)

        emoji_track, emoji_y = _prepare_emoji_overlay(
            transcript,
            duration,
            data_dir,
            os.path.dirname(ass_path),
            auto_emojis,
            caption_position,
            height,
            font_size,
            caption_mode,
        )
        if emoji_track:
            burn_subtitles(
                video_path,
                ass_path,
                output_path,
                emoji_track_path=emoji_track,
                emoji_y_pos=emoji_y,
            )
        else:
            burn_subtitles(video_path, ass_path, output_path)

        # ------------------------------------------------------------------
        # Phase 5: clean up temp files and finalise
        # ------------------------------------------------------------------
        temp_job_dir = os.path.join(data_dir, "temp", job_id)
        if os.path.isdir(temp_job_dir):
            shutil.rmtree(temp_job_dir, ignore_errors=True)

        storage.update_status(
            job_id,
            status="completed",
            progress=100,
            output_path=output_path,
            processing_time_ms=int((time.time() - start_time) * 1000),
        )

    except Exception as exc:  # noqa: BLE001
        logger.exception("Job %s failed: %s", job_id, exc)
        storage.update_status(job_id, status="failed", error=str(exc))


def rerender_caption_job(
    storage,
    job_id: str,
    data_dir: str,
    *,
    transcript: dict | None = None,
    caption_style: str | None = None,
    caption_position: int | None = None,
    custom_font: str | None = None,
    font_weight: str | None = None,
    weight_transition: str | None = None,
    primary_color: str | None = None,
    highlight_color: str | None = None,
    outline_color: str | None = None,
    background_color: str | None = None,
    font_style: str | None = None,
    text_casing: str | None = None,
    font_size: int | None = None,
    caption_mode: str | None = None,
    outline_size: float | None = None,
    auto_emojis: str | None = None,
    multi_color: bool | None = None,
) -> bool:
    """Re-render an existing job's video with updated transcript and/or styles."""
    job = storage.get_job(job_id)
    if not job:
        raise ValueError(f"Job {job_id} not found")

    video_path = job.get("video_path")
    if not video_path or not os.path.isfile(video_path):
        raise FileNotFoundError(f"Source video {video_path} not found")

    start_time = time.time()
    storage.update_status(job_id, status="processing", phase="burning", progress=50)

    # Use updated transcript or existing
    if transcript is None:
        transcript = job.get("transcript")
    if transcript is None:
        # Try loading from output directory
        transcript_path = os.path.join(data_dir, "output", job_id, "transcript.json")
        if os.path.isfile(transcript_path):
            with open(transcript_path, "r", encoding="utf-8") as fh:
                transcript = json.load(fh)

    if not transcript:
        raise ValueError("No transcript available to re-render")

    # Resolve settings with fallbacks to existing job settings
    final_style = caption_style or job.get("caption_style", "hormozi")
    final_position = caption_position if caption_position is not None else job.get("caption_position", 10)
    final_font = custom_font if custom_font is not None else job.get("custom_font")
    final_font_weight = font_weight if font_weight is not None else job.get("font_weight")
    final_weight_trans = weight_transition if weight_transition is not None else job.get("weight_transition", "none")
    final_primary = primary_color if primary_color is not None else job.get("primary_color")
    final_highlight = highlight_color if highlight_color is not None else job.get("highlight_color")
    final_outline = outline_color if outline_color is not None else job.get("outline_color")
    final_bg = background_color if background_color is not None else job.get("background_color")
    final_font_style = font_style if font_style is not None else job.get("font_style")
    final_casing = text_casing if text_casing is not None else job.get("text_casing")
    final_font_size = font_size if font_size is not None else job.get("font_size", 100)
    final_caption_mode = caption_mode if caption_mode is not None else job.get("caption_mode", "phrase")
    final_outline_size = outline_size if outline_size is not None else job.get("outline_size")
    final_auto_emojis = auto_emojis if auto_emojis is not None else job.get("auto_emojis", "off")
    final_multi_color = multi_color if multi_color is not None else bool(job.get("multi_color", False))

    # Probe video for dimensions & duration
    width, height, duration = probe_video(video_path)

    output_dir = os.path.join(data_dir, "output", job_id)
    os.makedirs(output_dir, exist_ok=True)
    ass_path = os.path.join(output_dir, "subtitles.ass")
    output_path = os.path.join(output_dir, "captioned.mp4")
    transcript_json_path = os.path.join(output_dir, "transcript.json")

    # Write updated transcript.json
    with open(transcript_json_path, "w", encoding="utf-8") as fh:
        json.dump(transcript, fh, indent=2, ensure_ascii=False)

    language = transcript.get("language") or job.get("language", "en")

    # Generate ASS
    generate_ass_from_transcript(
        transcript=transcript,
        duration=duration,
        output_path=ass_path,
        caption_style=final_style,
        caption_position=final_position,
        language=language,
        video_width=width,
        video_height=height,
        custom_font=final_font,
        font_weight=final_font_weight,
        weight_transition=final_weight_trans,
        primary_color=final_primary,
        highlight_color=final_highlight,
        outline_color=final_outline,
        background_color=final_bg,
        font_style=final_font_style,
        text_casing=final_casing,
        font_size=final_font_size,
        caption_mode=final_caption_mode,
        outline_size=final_outline_size,
        multi_color=final_multi_color,
    )

    storage.update_status(job_id, phase="finalizing", progress=90)

    emoji_track, emoji_y = _prepare_emoji_overlay(
        transcript,
        duration,
        data_dir,
        output_dir,
        final_auto_emojis,
        final_position,
        height,
        final_font_size,
        final_caption_mode,
    )
    # Burn subtitles
    if emoji_track:
        burn_subtitles(
            video_path,
            ass_path,
            output_path,
            emoji_track_path=emoji_track,
            emoji_y_pos=emoji_y,
        )
    else:
        burn_subtitles(video_path, ass_path, output_path)

    # Update job fields in storage
    storage.update_job(
        job_id,
        caption_style=final_style,
        caption_position=final_position,
        custom_font=final_font,
        font_weight=final_font_weight,
        weight_transition=final_weight_trans,
        primary_color=final_primary,
        highlight_color=final_highlight,
        outline_color=final_outline,
        background_color=final_bg,
        font_style=final_font_style,
        text_casing=final_casing,
        font_size=final_font_size,
        caption_mode=final_caption_mode,
        outline_size=final_outline_size,
        auto_emojis=final_auto_emojis,
        multi_color=final_multi_color,
        transcript=transcript,
    )
    storage.update_status(
        job_id,
        status="completed",
        progress=100,
        output_path=output_path,
        processing_time_ms=int((time.time() - start_time) * 1000),
    )
    return True


def retranscribe_caption_job(
    storage,
    job_id: str,
    data_dir: str,
    *,
    transcription_language: str | None = None,
    whisper_model: str | None = None,
    hotwords: str | None = None,
) -> bool:
    """Re-run Whisper speech-to-text on an existing job's source video and re-burn captions.

    Preserves all existing typography, color, position, and emoji settings while
    replacing the transcript with a fresh transcription using the requested
    language preset, model size, and boost vocabulary.
    """
    job = storage.get_job(job_id)
    if not job:
        raise ValueError(f"Job {job_id} not found")

    video_path = job.get("video_path")
    if not video_path or not os.path.isfile(video_path):
        raise FileNotFoundError(f"Source video {video_path} not found")

    start_time = time.time()
    storage.update_status(job_id, status="processing", phase="transcribing", progress=10)

    final_trans_lang = (
        transcription_presets.normalize_transcription_language(transcription_language)
        if transcription_language is not None
        else job.get("transcription_language", "auto")
    )
    final_model = (
        transcription_presets.resolve_model_size(whisper_model)
        if whisper_model
        else job.get("whisper_model")
    )
    final_hotwords = (
        hotwords.strip() if isinstance(hotwords, str) else job.get("hotwords")
    ) or None

    width, height, duration = probe_video(video_path)
    storage.update_status(job_id, duration=duration, progress=20)

    transcript = transcribe_audio(
        video_path,
        transcription_language=final_trans_lang,
        whisper_model=final_model,
        hotwords=final_hotwords,
    )
    language = transcript.get("language", "en")

    storage.update_job(
        job_id,
        transcription_language=final_trans_lang,
        whisper_model=final_model,
        hotwords=final_hotwords or "",
        language=language,
        transcript=transcript,
    )
    storage.update_status(
        job_id,
        status="processing",
        phase="burning",
        progress=55,
        language=language,
        transcript=transcript,
    )

    output_dir = os.path.join(data_dir, "output", job_id)
    os.makedirs(output_dir, exist_ok=True)
    transcript_json_path = os.path.join(output_dir, "transcript.json")
    with open(transcript_json_path, "w", encoding="utf-8") as fh:
        json.dump(transcript, fh, indent=2, ensure_ascii=False)

    ass_path = os.path.join(output_dir, "subtitles.ass")
    output_path = os.path.join(output_dir, "captioned.mp4")

    generate_ass_from_transcript(
        transcript=transcript,
        duration=duration,
        output_path=ass_path,
        caption_style=job.get("caption_style", "hormozi"),
        caption_position=job.get("caption_position", 10),
        language=language,
        video_width=width,
        video_height=height,
        custom_font=job.get("custom_font"),
        font_weight=job.get("font_weight"),
        weight_transition=job.get("weight_transition", "none"),
        primary_color=job.get("primary_color"),
        highlight_color=job.get("highlight_color"),
        outline_color=job.get("outline_color"),
        background_color=job.get("background_color"),
        font_style=job.get("font_style"),
        text_casing=job.get("text_casing"),
        font_size=job.get("font_size", 100),
        caption_mode=job.get("caption_mode", "phrase"),
        outline_size=job.get("outline_size"),
        multi_color=bool(job.get("multi_color", False)),
    )

    storage.update_status(job_id, phase="finalizing", progress=90)

    emoji_track, emoji_y = _prepare_emoji_overlay(
        transcript,
        duration,
        data_dir,
        output_dir,
        job.get("auto_emojis", "off"),
        job.get("caption_position", 10),
        height,
        job.get("font_size", 100),
        job.get("caption_mode", "phrase"),
    )
    if emoji_track:
        burn_subtitles(
            video_path,
            ass_path,
            output_path,
            emoji_track_path=emoji_track,
            emoji_y_pos=emoji_y,
        )
    else:
        burn_subtitles(video_path, ass_path, output_path)

    storage.update_status(
        job_id,
        status="completed",
        progress=100,
        language=language,
        output_path=output_path,
        processing_time_ms=int((time.time() - start_time) * 1000),
    )
    return True


