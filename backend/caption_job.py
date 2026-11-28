"""Caption job processing pipeline.

Runs the full video captioning workflow:
  1. Probe video for dimensions and duration (ffprobe)
  2. Transcribe audio with word-level timestamps (faster-whisper)
  3. Generate ASS subtitle file
  4. Burn subtitles into video (ffmpeg)
  5. Clean up temp files and mark job completed
"""

import json
import logging
import os
import shutil
import subprocess
import threading
import time

logger = logging.getLogger(__name__)

# Default Whisper model size; override via env var to trade speed vs accuracy.
_WHISPER_MODEL_SIZE = os.environ.get("WHISPER_MODEL_SIZE", "base")
_WHISPER_DEVICE = os.environ.get("WHISPER_DEVICE", "cpu")
_WHISPER_CPU_THREADS = int(os.environ.get("WHISPER_CPU_THREADS", "8"))
_VIDEO_ENCODER = os.environ.get("CAPITE_VIDEO_ENCODER", "auto").lower()

_whisper_model_lock = threading.Lock()
_whisper_model_cache = None


def _get_whisper_model():
    """Return a cached faster-whisper WhisperModel instance."""
    global _whisper_model_cache
    if _whisper_model_cache is None:
        with _whisper_model_lock:
            if _whisper_model_cache is None:
                from faster_whisper import WhisperModel  # type: ignore[import]

                _whisper_model_cache = WhisperModel(
                    _WHISPER_MODEL_SIZE,
                    device=_WHISPER_DEVICE,
                    compute_type="int8",
                    cpu_threads=_WHISPER_CPU_THREADS,
                )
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


def transcribe_audio(video_path: str) -> dict:
    """Transcribe *video_path* using faster-whisper with word-level timestamps.

    Returns a dict with keys:
        language  (str)   – detected language code, e.g. "en"
        segments  (list)  – list of segment dicts, each containing:
            start, end, text, words (list of word dicts with start/end/word)

    The model size is controlled by the ``WHISPER_MODEL_SIZE`` environment
    variable (default: "base").
    """
    model = _get_whisper_model()
    segments_iter, info = model.transcribe(
        video_path,
        word_timestamps=True,
        vad_filter=True,
    )

    segments = []
    for seg in segments_iter:
        words = []
        for w in (seg.words or []):
            words.append({"word": w.word, "start": w.start, "end": w.end})
        segments.append({
            "start": seg.start,
            "end": seg.end,
            "text": seg.text.strip(),
            "words": words,
        })

    return {
        "language": info.language,
        "segments": segments,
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
) -> bool:
    """Burn ASS subtitles (and optional single-track RGBA emoji overlay) into *video_path*.

    Always normalizes input to ``yuv420p`` before ``ass`` / ``overlay`` so ``yuvj420p``
    full-range sources never clip or double vertically under ``h264_nvenc``.
    """
    _check_ass_filter_available()

    escaped_ass = _escape_ffmpeg_filter_path(ass_path)
    if emoji_track_path and os.path.isfile(emoji_track_path):
        y_val = emoji_y_pos if emoji_y_pos is not None else 1200
        base_cmd = [
            "ffmpeg",
            "-y",
            "-i", video_path,
            "-i", emoji_track_path,
            "-filter_complex",
            (
                f"[0:v]format=yuv420p,ass='{escaped_ass}'[vsub];"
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
            "-vf", f"format=yuv420p,ass='{escaped_ass}'",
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

