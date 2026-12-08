"""Post-processing for Whisper transcripts with Tagalog & Taglish cleanup.

Handles three recurring issues in short-form Tagalog/Taglish captions:
1. Phantom Whisper hallucinations over background music or silence
   (e.g., "Salamat sa panonood", "Subtitles by...", or repeated-word loops).
2. Broken word-level BPE tokens around Tagalog hyphenated affixes/reduplications
   (``mag`` + ``-`` + ``ingat`` -> ``mag-ingat``, ``i`` + ``-try`` -> ``i-try``)
   and detached apostrophes (``'`` + ``yung`` -> ``'yung``, ``don`` + ``'t`` -> ``don't``),
   which otherwise flash as stray punctuation in One Word at a Time mode.
3. Zero-duration or inverted word timestamps.
"""

from __future__ import annotations

import re

# Known unconditional Whisper boilerplate (subtitler credits / URLs)
_UNCONDITIONAL_HALLUCINATIONS = (
    "amara.org",
    "subtitles by",
    "captioned by",
    "captions by",
    "transcribed by",
    "www.",
    "http://",
    "https://",
)

# Common YouTube-trained Whisper phantom outros (filtered when segment confidence
# is low or when duplicated across consecutive segments).
_LOW_CONFIDENCE_PHANTOMS = {
    "salamat sa panonood",
    "maraming salamat sa panonood",
    "salamat sa inyong panonood",
    "maraming salamat sa inyong panonood",
    "salamat sa pakikinig",
    "mag subscribe",
    "mag-subscribe",
    "mag-subscribe sa aming channel",
    "huwag kalimutang mag-subscribe",
    "thank you for watching",
    "thanks for watching",
    "please subscribe",
    "like and subscribe",
    "mbc news",
}

_PUNCT_ONLY_RE = re.compile(r"^[\.,!?;:\u2026]+$")
_STRIP_PUNCT_RE = re.compile(r"[^\w\s-]", flags=re.UNICODE)


def _normalize_for_match(text: str) -> str:
    cleaned = _STRIP_PUNCT_RE.sub("", text.lower())
    return " ".join(cleaned.split())


def is_hallucinated_segment(
    text: str,
    *,
    no_speech_prob: float | None = None,
    avg_logprob: float | None = None,
) -> bool:
    """Return True if a transcribed segment is almost certainly a Whisper hallucination."""
    stripped = (text or "").strip()
    if not stripped:
        return True

    lower = stripped.lower()
    if any(marker in lower for marker in _UNCONDITIONAL_HALLUCINATIONS):
        return True

    normalized = _normalize_for_match(stripped)
    if not normalized:
        return True

    low_conf = (
        (no_speech_prob is not None and no_speech_prob >= 0.45)
        or (avg_logprob is not None and avg_logprob <= -0.85)
    )
    if low_conf and normalized in _LOW_CONFIDENCE_PHANTOMS:
        return True

    # Degenerate repetition loop: same short word repeated 5+ times with no other content
    tokens = normalized.split()
    if len(tokens) >= 5 and len(set(tokens)) == 1:
        return True

    return False


def _trim_word_repetition_loop(words: list[dict]) -> list[dict]:
    """Trim runaway consecutive identical-word hallucination tails (5+ repeats)."""
    if len(words) < 5:
        return words

    cleaned: list[dict] = []
    run_token = ""
    run_count = 0

    for w in words:
        token = _normalize_for_match(str(w.get("word", "")))
        if token and token == run_token:
            run_count += 1
        else:
            run_token = token
            run_count = 1
        # Keep up to 3 natural repetitions (e.g. "wait wait wait"), drop runaway loops
        if run_count <= 3:
            cleaned.append(w)

    return cleaned


def merge_fragmented_words(words: list[dict]) -> list[dict]:
    """Re-stitch broken hyphenated words, contractions, and stray punctuation tokens.

    Examples:
        - ``["mag", "-", "ingat"]`` -> ``["mag-ingat"]``
        - ``["i-", "try"]`` -> ``["i-try"]``
        - ``["'", "yung"]`` -> ``["'yung"]``
        - ``["don", "'t"]`` -> ``["don't"]``
        - ``["Sige", "!"]`` -> ``["Sige!"]``
    """
    if not words:
        return []

    raw_items: list[dict] = []
    for item in words:
        raw_text = str(item.get("word", ""))
        stripped = raw_text.strip()
        if not stripped:
            continue
        start = float(item.get("start", 0.0))
        end = float(item.get("end", start))
        raw_items.append({
            "raw": raw_text,
            "word": stripped,
            "start": start,
            "end": max(end, start),
        })

    if not raw_items:
        return []

    # Real faster-whisper tokens carry leading spaces before new words; only use
    # space-absence heuristics (Cases A-suffix, E, G) when the input preserves them.
    has_whisper_spacing = any(
        item["raw"].startswith(" ") for item in raw_items[1:]
    )

    # Pass 1: merge standalone hyphens, trailing/leading hyphens, apostrophes, and punctuation
    merged: list[dict] = []
    i = 0
    while i < len(raw_items):
        curr = dict(raw_items[i])
        token = curr["word"]

        # Case A: leading standalone apostrophe/quote before a word ("'" + "yung" -> "'yung")
        if token in ("'", "’") and i + 1 < len(raw_items):
            nxt = raw_items[i + 1]
            nxt_tok = nxt["word"]
            if nxt_tok and nxt_tok[0].isalnum():
                combined = {
                    "raw": curr["raw"] + nxt["raw"],
                    "word": f"'{nxt_tok}",
                    "start": min(curr["start"], nxt["start"]),
                    "end": max(curr["end"], nxt["end"]),
                }
                # If this was a contraction suffix like "don" + "'" + "t", attach to previous
                if (
                    merged
                    and has_whisper_spacing
                    and not curr["raw"].startswith(" ")
                    and nxt_tok.lower() in ("t", "s", "m", "re", "ve", "ll", "d")
                ):
                    merged[-1]["word"] += combined["word"]
                    merged[-1]["end"] = max(merged[-1]["end"], combined["end"])
                else:
                    merged.append(combined)
                i += 2
                continue

        # Case B: standalone hyphen between two words ("mag" + "-" + "ingat" -> "mag-ingat")
        if token in ("-", "–", "—") and merged and i + 1 < len(raw_items):
            nxt = raw_items[i + 1]
            if nxt["word"] and nxt["word"][0].isalnum():
                merged[-1]["word"] = f"{merged[-1]['word']}-{nxt['word']}"
                merged[-1]["end"] = max(merged[-1]["end"], curr["end"], nxt["end"])
                i += 2
                continue

        # Case C: previous token ends with hyphen ("mag-" + "ingat" -> "mag-ingat")
        if merged and merged[-1]["word"].endswith("-") and token[0].isalnum():
            merged[-1]["word"] = f"{merged[-1]['word']}{token}"
            merged[-1]["end"] = max(merged[-1]["end"], curr["end"])
            i += 1
            continue

        # Case D: current token starts with hyphen ("i" + "-try" -> "i-try")
        if merged and token.startswith("-") and len(token) > 1 and token[1].isalnum():
            merged[-1]["word"] = f"{merged[-1]['word']}{token}"
            merged[-1]["end"] = max(merged[-1]["end"], curr["end"])
            i += 1
            continue

        # Case E: apostrophe contraction suffix ("don" + "'t", "let" + "'s")
        if (
            merged
            and (token.startswith("'") or token.startswith("’"))
            and len(token) > 1
            and (
                (has_whisper_spacing and not curr["raw"].startswith(" "))
                or token[1:].lower() in ("t", "s", "m", "re", "ve", "ll", "d")
            )
        ):
            merged[-1]["word"] = f"{merged[-1]['word']}{token}"
            merged[-1]["end"] = max(merged[-1]["end"], curr["end"])
            i += 1
            continue

        # Case F: standalone punctuation token attaches to previous word ("Sige" + "!" -> "Sige!")
        if merged and _PUNCT_ONLY_RE.match(token):
            merged[-1]["word"] = f"{merged[-1]['word']}{token}"
            merged[-1]["end"] = max(merged[-1]["end"], curr["end"])
            i += 1
            continue

        # Case G: Whisper subword continuation (no leading space on second alphanumeric token,
        # e.g. " pina" + "kain" or " Sob" + "rang")
        if (
            merged
            and has_whisper_spacing
            and not curr["raw"].startswith(" ")
            and token[0].isalnum()
            and merged[-1]["word"][-1].isalnum()
            and (curr["start"] - merged[-1]["end"]) <= 0.15
        ):
            merged[-1]["word"] = f"{merged[-1]['word']}{token}"
            merged[-1]["end"] = max(merged[-1]["end"], curr["end"])
            i += 1
            continue

        merged.append(curr)
        i += 1

    # Pass 2: trim runaway identical-word loops and normalize timestamps
    merged = _trim_word_repetition_loop(merged)
    result: list[dict] = []
    for item in merged:
        start = round(max(0.0, float(item["start"])), 3)
        end = round(max(start + 0.04, float(item["end"])), 3)
        result.append({
            "word": item["word"],
            "start": start,
            "end": end,
        })
    return result


def clean_transcript_segments(segments: list[dict]) -> list[dict]:
    """Scrub hallucinations and merge fragmented Tagalog/Taglish word tokens.

    Each input segment dict may optionally include Whisper confidence metadata
    (``no_speech_prob``, ``avg_logprob``); those internal keys are stripped from
    the returned segment dicts so downstream transcript JSON stays clean.
    """
    cleaned_segments: list[dict] = []
    prev_normalized = ""

    for seg in segments:
        raw_text = str(seg.get("text", "")).strip()
        no_speech_prob = seg.get("no_speech_prob")
        avg_logprob = seg.get("avg_logprob")

        if is_hallucinated_segment(
            raw_text,
            no_speech_prob=no_speech_prob,
            avg_logprob=avg_logprob,
        ):
            continue

        normalized = _normalize_for_match(raw_text)
        # Drop exact duplicate back-to-back phantom outros
        if normalized in _LOW_CONFIDENCE_PHANTOMS and normalized == prev_normalized:
            continue

        merged_words = merge_fragmented_words(seg.get("words") or [])
        if merged_words:
            text = " ".join(w["word"] for w in merged_words)
            start = merged_words[0]["start"]
            end = max(merged_words[-1]["end"], float(seg.get("end", merged_words[-1]["end"])))
        else:
            text = raw_text
            start = round(max(0.0, float(seg.get("start", 0.0))), 3)
            end = round(max(start + 0.05, float(seg.get("end", start))), 3)

        if not text:
            continue

        cleaned_segments.append({
            "start": round(float(start), 3),
            "end": round(float(end), 3),
            "text": text,
            "words": merged_words,
        })
        prev_normalized = normalized

    return cleaned_segments
