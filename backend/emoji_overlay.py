"""Animated narration emoji engine using Google Noto Animated Emoji + Apple 160px Glossy fallback.

Produces ONE frame-accurate 30fps transparent RGBA ``.mov`` overlay track (``png`` / ``qtrle``)
with real moving emoji animations, elastic spring pop-in/out, and gentle floating motion.
"""

import logging
import math
import os
import re
import urllib.request
from typing import Optional

import av
import numpy as np

logger = logging.getLogger(__name__)

_NOTO_ANIM_CDN = "https://fonts.gstatic.com/s/e/notoemoji/latest/{code}/512.gif"
_APPLE_160_CDN = "https://raw.githubusercontent.com/iamcal/emoji-data/master/img-apple-160/{code}.png"
_APPLE_64_CDN = "https://cdn.jsdelivr.net/npm/emoji-datasource-apple@15.1.2/img/apple/64/{code}.png"

# Two-word phrases checked before single words for smarter narration matching
PHRASE_EMOJIS: dict[str, str] = {
    "bank heist": "🏦",
    "credit card": "💳",
    "debit card": "💳",
    "prize money": "💸",
    "bulk tickets": "🎟️",
    "lottery ticket": "🎟️",
    "lottery tickets": "🎟️",
    "roll down": "📉",
    "rolls down": "📉",
    "rolled down": "📉",
    "wall street": "📈",
    "stock market": "📈",
    "real estate": "🏠",
    "high school": "🏫",
    "dorm friends": "🎓",
    "college dorm": "🎓",
    "dark web": "🕸️",
    "united states": "🇺🇸",
    "new york": "🗽",
    "white house": "🏛️",
    "red flag": "🚩",
    "secret money": "💰",
    "money orders": "💸",
    "deutsche bank": "🇩🇪",
    "one clerk": "👩‍💼",
    "every payment": "💳",
    "best friend": "🤝",
    "best friends": "🤝",
    "police car": "🚨",
    "phone call": "📱",
    "breaking news": "📰",
    "mind blown": "🤯",
    "good luck": "🍀",
    "bad luck": "😬",
    "time bomb": "💣",
}

# Single-word narration keyword -> emoji map (prioritising expressive animated emojis)
KEYWORD_EMOJIS: dict[str, str] = {
    # Tech & Hacking
    "hacker": "👨‍💻",
    "hackers": "👨‍💻",
    "hack": "👨‍💻",
    "hacked": "👨‍💻",
    "hacking": "👨‍💻",
    "code": "💻",
    "coding": "💻",
    "computer": "💻",
    "laptop": "💻",
    "screen": "🖥️",
    "server": "🖥️",
    "servers": "🖥️",
    "virus": "🦠",
    "malware": "🦠",
    "bug": "🐛",
    "glitch": "⚡",
    "typo": "⌨️",
    "keyboard": "⌨️",
    "type": "⌨️",
    "typed": "⌨️",
    "ai": "🤖",
    "robot": "🤖",
    "phone": "📱",
    "app": "📱",
    "email": "📧",
    "emails": "📧",
    "message": "💬",
    "messages": "💬",
    "text": "💬",
    "internet": "🌐",
    "online": "🌐",
    "website": "🌐",
    "cyber": "🔐",
    "password": "🔑",
    "key": "🔑",
    "keys": "🔑",
    "lock": "🔒",
    "locked": "🔒",
    "unlock": "🔓",
    "data": "📊",
    "math": "🧮",
    "calculator": "🧮",
    "calculate": "🧮",
    "calculated": "🧮",
    "numbers": "🔢",
    "number": "🔢",
    "odds": "🎲",
    "probability": "🎲",
    "chance": "🎲",
    "algorithm": "⚙️",
    "system": "⚙️",
    # Money, Lottery & Finance
    "money": "💰",
    "cash": "💸",
    "dollar": "💸",
    "dollars": "💸",
    "buck": "💵",
    "bucks": "💵",
    "million": "💸",
    "millions": "💸",
    "billion": "💸",
    "billions": "💸",
    "trillion": "💸",
    "thousand": "💵",
    "rich": "🤑",
    "wealth": "💰",
    "wealthy": "🤑",
    "profit": "📈",
    "profits": "📈",
    "grow": "📈",
    "grows": "📈",
    "grew": "📈",
    "stock": "📈",
    "stocks": "📈",
    "invest": "📈",
    "crypto": "🪙",
    "bitcoin": "🪙",
    "bank": "🏦",
    "banks": "🏦",
    "banking": "🏦",
    "vault": "🏦",
    "heist": "🕵️",
    "steal": "🕵️",
    "stole": "🕵️",
    "stolen": "🕵️",
    "robbery": "🚨",
    "payment": "💳",
    "payments": "💳",
    "pay": "💳",
    "paid": "💳",
    "purchase": "🛒",
    "buy": "🛒",
    "bought": "🛒",
    "buying": "🛒",
    "spend": "💸",
    "spent": "💸",
    "transfer": "💸",
    "transfers": "💸",
    "wire": "💸",
    "order": "📄",
    "orders": "📄",
    "check": "🔍",
    "checks": "🔍",
    "checked": "🔍",
    "checking": "🔍",
    "lottery": "🎟️",
    "lotto": "🎟️",
    "ticket": "🎟️",
    "tickets": "🎟️",
    "jackpot": "🎰",
    "casino": "🎰",
    "bet": "🎲",
    "gamble": "🎲",
    "prize": "🏆",
    "prizes": "🏆",
    "win": "🏆",
    "won": "🏆",
    "winner": "🏆",
    "winners": "🏆",
    "winning": "🏆",
    "gold": "🥇",
    "diamond": "💎",
    "price": "🏷️",
    "cost": "💵",
    "worth": "💰",
    "free": "🎉",
    "debt": "📉",
    "crash": "💥",
    "loss": "📉",
    "lose": "📉",
    "lost": "📉",
    # People & Roles
    "clerk": "👩‍💼",
    "worker": "👷",
    "employee": "👨‍💼",
    "boss": "👔",
    "ceo": "👔",
    "student": "🎓",
    "students": "🎓",
    "mit": "🎓",
    "college": "🎓",
    "university": "🎓",
    "dorm": "🎓",
    "school": "🏫",
    "teacher": "👨‍🏫",
    "professor": "👨‍🏫",
    "doctor": "👨‍⚕️",
    "police": "🚨",
    "cop": "👮",
    "cops": "👮",
    "fbi": "🕵️",
    "detective": "🕵️",
    "agent": "🕵️",
    "criminal": "🦹",
    "thief": "🦹",
    "king": "👑",
    "queen": "👑",
    "president": "🏛️",
    "government": "🏛️",
    "state": "🏛️",
    "lawyer": "⚖️",
    "judge": "⚖️",
    "court": "⚖️",
    "law": "⚖️",
    "legal": "⚖️",
    "illegal": "🚫",
    "rule": "📜",
    "rules": "📜",
    "loophole": "💡",
    "prison": "⛓️",
    "jail": "⛓️",
    "friends": "🥳",
    "friend": "🤝",
    "gathers": "👥",
    "gathered": "👥",
    "people": "👥",
    "team": "👥",
    "crowd": "👥",
    "group": "👥",
    # Countries & Places
    "deutsche": "🇩🇪",
    "german": "🇩🇪",
    "germany": "🇩🇪",
    "bangladesh": "🇧🇩",
    "america": "🇺🇸",
    "american": "🇺🇸",
    "usa": "🇺🇸",
    "massachusetts": "🇺🇸",
    "york": "🗽",
    "china": "🇨🇳",
    "chinese": "🇨🇳",
    "japan": "🇯🇵",
    "japanese": "🇯🇵",
    "uk": "🇬🇧",
    "britain": "🇬🇧",
    "london": "🇬🇧",
    "france": "🇫🇷",
    "french": "🇫🇷",
    "india": "🇮🇳",
    "indian": "🇮🇳",
    "russia": "🇷🇺",
    "russian": "🇷🇺",
    "philippines": "🇵🇭",
    "world": "🌍",
    "global": "🌍",
    "earth": "🌍",
    "city": "🏙️",
    "store": "🏪",
    "stores": "🏪",
    "shop": "🏪",
    "house": "🏠",
    "home": "🏠",
    # Emotions, Alerts & Storytelling
    "secret": "🤫",
    "secrets": "🤫",
    "hidden": "🤫",
    "quiet": "🤫",
    "stop": "🛑",
    "stopped": "🛑",
    "stopping": "🛑",
    "alert": "🚨",
    "alarm": "🚨",
    "warning": "⚠️",
    "danger": "⚠️",
    "risk": "⚠️",
    "mistake": "❌",
    "error": "❌",
    "wrong": "❌",
    "failed": "❌",
    "fail": "❌",
    "success": "✅",
    "correct": "✅",
    "worked": "✅",
    "fire": "🔥",
    "crazy": "🤯",
    "insane": "🤯",
    "wild": "🤯",
    "unbelievable": "🤯",
    "mind": "🤯",
    "brain": "🧠",
    "smart": "🧠",
    "genius": "🧠",
    "brilliant": "💡",
    "idea": "💡",
    "plan": "💡",
    "strategy": "🎯",
    "think": "🤔",
    "thinking": "🤔",
    "noticed": "👀",
    "notice": "👀",
    "discovered": "💡",
    "discover": "💡",
    "shock": "😱",
    "shocked": "😱",
    "scary": "😱",
    "fear": "😨",
    "angry": "😡",
    "furious": "😡",
    "love": "❤️",
    "heart": "❤️",
    "dead": "💀",
    "death": "💀",
    "kill": "💀",
    "war": "⚔️",
    "fight": "🥊",
    "fast": "⚡",
    "quick": "⚡",
    "suddenly": "⚡",
    "instant": "⚡",
    "power": "⚡",
    "energy": "⚡",
    "clock": "⏰",
    "midnight": "🌙",
    "night": "🌙",
    "morning": "☀️",
    "rocket": "🚀",
    "launch": "🚀",
    "explode": "💥",
    "boom": "💥",
    "target": "🎯",
    "aiming": "🎯",
    "goal": "🎯",
    "eyes": "👀",
    "watch": "👀",
    "look": "👀",
    "looked": "👀",
    "saw": "👀",
    "found": "🔎",
    "search": "🔎",
    "clue": "🔎",
    "investigate": "🔎",
    "investigation": "🔎",
    "book": "📖",
    "story": "📖",
    "news": "📰",
    "music": "🎵",
    "song": "🎵",
    "car": "🚗",
    "drive": "🚗",
    "driving": "🚗",
    "plane": "✈️",
    "flight": "✈️",
    "coffee": "☕",
    "food": "🍔",
    # Tagalog & Taglish narration keywords
    "pera": "💰",
    "salapi": "💸",
    "yaman": "💰",
    "mayaman": "💰",
    "sulit": "🔥",
    "budol": "🛍️",
    "gastos": "💸",
    "sweldo": "💵",
    "sahod": "💵",
    "grabe": "🤯",
    "lupet": "🔥",
    "malupit": "🔥",
    "astig": "🔥",
    "lodi": "🔥",
    "apoy": "🔥",
    "init": "🔥",
    "mainit": "🔥",
    "gulat": "😱",
    "nagulat": "😱",
    "nakakatakot": "😱",
    "takot": "😨",
    "galit": "😡",
    "inis": "😡",
    "tawa": "😂",
    "nakakatawa": "😂",
    "charot": "😂",
    "iyak": "😭",
    "umiyak": "😭",
    "lungkot": "😢",
    "malungkot": "😢",
    "saya": "🎉",
    "masaya": "🎉",
    "panalo": "🏆",
    "nanalo": "🏆",
    "talo": "📉",
    "natalo": "📉",
    "puso": "❤️",
    "mahal": "❤️",
    "kilig": "😍",
    "pagibig": "❤️",
    "isip": "🤔",
    "iniisip": "🤔",
    "tingnan": "👀",
    "tingin": "👀",
    "sikreto": "🤫",
    "oras": "⏰",
    "gabi": "🌙",
    "umaga": "☀️",
    "bahay": "🏠",
    "kotse": "🚗",
    "sasakyan": "🚗",
    "eroplano": "✈️",
    "pulis": "🚨",
    "kain": "🍽️",
    "pagkain": "🍔",
    "kape": "☕",
    "tulog": "😴",
    "trabaho": "💼",
    "eskwela": "🎓",
    "paaralan": "🏫",
    "balita": "📰",
    "kwento": "📖",
    "kanta": "🎵",
    "musika": "🎵",
    "tama": "✅",
    "mali": "❌",
    "bilis": "⚡",
    "mabilis": "⚡",
    "lakas": "💪",
    "malakas": "💪",
    "sakit": "🤕",
    "ospital": "🏥",
}

_PUNCT_RE = re.compile(r"[^a-z0-9]+")
_EXPLICIT_EMOJI_RE = re.compile(
    "["
    "\U0001F300-\U0001F9FF"
    "\U0001FA00-\U0001FAFF"
    "\U00002600-\U000027BF"
    "]+",
)


def match_word_emoji(word: str, next_word: Optional[str] = None) -> Optional[str]:
    """Return an emoji matching *word* (or the 2-word phrase *word + next_word*)."""
    explicit = _EXPLICIT_EMOJI_RE.search(word)
    if explicit:
        return explicit.group(0)[0]

    c1 = _PUNCT_RE.sub("", word.lower())
    if next_word:
        c2 = _PUNCT_RE.sub("", next_word.lower())
        if c1 and c2:
            phrase = f"{c1} {c2}"
            if phrase in PHRASE_EMOJIS:
                return PHRASE_EMOJIS[phrase]

    if c1 and c1 in KEYWORD_EMOJIS:
        return KEYWORD_EMOJIS[c1]

    if word.strip().startswith("$") and any(c.isdigit() for c in word):
        return "💸"
    return None


def _emoji_codepoints(emoji: str, *, sep: str, keep_fe0f_without_zwj: bool = False) -> str:
    cps = [f"{ord(ch):x}" for ch in emoji]
    if not keep_fe0f_without_zwj and "200d" not in cps:
        cps = [cp for cp in cps if cp != "fe0f"]
    return sep.join(cps)


def _download_bytes(url: str, timeout: float = 6.0) -> Optional[bytes]:
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Capite/1.0"})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = resp.read()
        return data if len(data) > 200 else None
    except Exception:  # noqa: BLE001
        return None


def ensure_emoji_asset(emoji: str, cache_dir: str) -> tuple[Optional[str], bool]:
    """Ensure an animated Noto GIF (preferred) or Apple 160px glossy PNG is cached locally.

    Returns ``(asset_path, is_animated_gif)``.
    """
    os.makedirs(cache_dir, exist_ok=True)
    noto_code = _emoji_codepoints(emoji, sep="_")
    apple_code = _emoji_codepoints(emoji, sep="-")

    gif_path = os.path.join(cache_dir, f"noto_{noto_code}.gif")
    miss_marker = os.path.join(cache_dir, f"noto_{noto_code}.miss")
    png_path = os.path.join(cache_dir, f"apple_{apple_code}.png")

    # 1. Preferred: Google Noto Animated 512px GIF
    if os.path.isfile(gif_path) and os.path.getsize(gif_path) > 500:
        return gif_path, True

    if not os.path.isfile(miss_marker):
        data = _download_bytes(_NOTO_ANIM_CDN.format(code=noto_code))
        if data:
            with open(gif_path, "wb") as fh:
                fh.write(data)
            return gif_path, True
        # Remember 404 so subsequent runs skip redundant network checks
        try:
            with open(miss_marker, "wb") as fh:
                fh.write(b"0")
        except OSError:
            pass

    # 2. High-res glossy fallback: Apple 160px PNG (then Apple 64px PNG)
    if os.path.isfile(png_path) and os.path.getsize(png_path) > 200:
        return png_path, False

    for template in (_APPLE_160_CDN, _APPLE_64_CDN):
        for keep_fe0f in (False, True):
            code = _emoji_codepoints(emoji, sep="-", keep_fe0f_without_zwj=keep_fe0f)
            data = _download_bytes(template.format(code=code))
            if data:
                with open(png_path, "wb") as fh:
                    fh.write(data)
                return png_path, False

    return None, False


def _decode_asset_frames(
    asset_path: str,
    base_px: int,
) -> tuple[list[av.VideoFrame], float]:
    """Decode an animated GIF or glossy PNG into RGBA VideoFrames sized to *base_px*."""
    frames: list[av.VideoFrame] = []
    source_fps = 24.0
    try:
        with av.open(asset_path) as container:
            stream = container.streams.video[0]
            if stream.average_rate and float(stream.average_rate) > 1.0:
                source_fps = min(60.0, max(6.0, float(stream.average_rate)))
            for frame in container.decode(video=0):
                rgba = frame.reformat(width=base_px, height=base_px, format="rgba")
                frames.append(rgba)
    except Exception as exc:  # noqa: BLE001
        logger.warning("Failed to decode emoji asset %s: %s", asset_path, exc)
    return frames, source_fps


def _composite_emoji_frame(
    src_frame: av.VideoFrame,
    canvas_px: int,
    scale_factor: float,
    y_offset: int,
) -> np.ndarray:
    """Place *src_frame* scaled by *scale_factor* and shifted by *y_offset* on a transparent canvas."""
    canvas = np.zeros((canvas_px, canvas_px, 4), dtype=np.uint8)
    target_w = max(8, min(canvas_px, int(round(src_frame.width * scale_factor))))
    target_h = max(8, min(canvas_px, int(round(src_frame.height * scale_factor))))

    if target_w == src_frame.width and target_h == src_frame.height:
        arr = src_frame.to_ndarray(format="rgba")
    else:
        arr = src_frame.reformat(width=target_w, height=target_h, format="rgba").to_ndarray(format="rgba")

    x0 = (canvas_px - target_w) // 2
    y0 = (canvas_px - target_h) // 2 + y_offset

    # Clip cleanly if y_offset pushes near canvas border
    src_y0 = max(0, -y0)
    dst_y0 = max(0, y0)
    copy_h = min(target_h - src_y0, canvas_px - dst_y0)
    if copy_h > 0:
        canvas[dst_y0 : dst_y0 + copy_h, x0 : x0 + target_w] = arr[src_y0 : src_y0 + copy_h, :]
    return canvas


def extract_emoji_cues(
    transcript: dict,
    cache_dir: str,
    *,
    min_gap_seconds: float = 0.8,
    max_cues: int = 60,
) -> list[dict]:
    """Scan *transcript* words/phrases and return non-overlapping timed animated emoji cues."""
    words: list[dict] = []
    for seg in transcript.get("segments", []):
        for w in seg.get("words", []):
            if w.get("word") and w.get("start") is not None and w.get("end") is not None:
                words.append(w)

    if not words:
        return []

    cues: list[dict] = []
    last_end = -min_gap_seconds
    last_emoji: Optional[str] = None

    for idx, w in enumerate(words):
        next_w = words[idx + 1]["word"] if idx + 1 < len(words) else None
        emoji = match_word_emoji(w["word"], next_w)
        if not emoji:
            continue

        start = max(0.0, float(w["start"]))
        # Keep each animated emoji visible long enough to enjoy its motion (0.9s..1.8s)
        end = float(w["end"])
        for lookahead in range(1, 4):
            if idx + lookahead < len(words):
                cand_end = float(words[idx + lookahead]["end"])
                if cand_end - start <= 1.8:
                    end = cand_end
        end = max(end, start + 0.95)

        if start < last_end + 0.15:
            continue
        if emoji == last_emoji and start < last_end + min_gap_seconds + 0.8:
            continue

        asset_path, is_gif = ensure_emoji_asset(emoji, cache_dir)
        if not asset_path:
            continue

        cues.append({
            "emoji": emoji,
            "asset_path": asset_path,
            "is_animated": is_gif,
            "start": start,
            "end": end,
        })
        last_end = end
        last_emoji = emoji
        if len(cues) >= max_cues:
            break

    return cues


def build_animated_emoji_track(
    cues: list[dict],
    total_duration: float,
    output_mov_path: str,
    emoji_px: int,
    *,
    fps: int = 30,
) -> tuple[Optional[str], int]:
    """Render all timed animated emojis into ONE lossless RGBA ``.mov`` track (``qtrle``).

    Every emoji gets:
      - Real animated frames when backed by Google Noto Animated GIFs
      - Elastic Submagic-style spring pop-in (0.2 -> 1.16 -> 1.0) & pop-out
      - Gentle floating bob motion so even Apple 160px glossy emojis feel alive

    Returns ``(output_mov_path, canvas_px)`` or ``(None, 0)``.
    """
    if not cues:
        return None, 0

    # Extra canvas margin so spring overshoot (1.16x) + vertical bob never clip
    canvas_px = int(math.ceil(emoji_px * 1.32))
    canvas_px += canvas_px % 2

    # Decode each unique asset once
    decoded_assets: dict[str, tuple[list[av.VideoFrame], float]] = {}
    for cue in cues:
        ap = cue["asset_path"]
        if ap not in decoded_assets:
            frames, src_fps = _decode_asset_frames(ap, emoji_px)
            if frames:
                decoded_assets[ap] = (frames, src_fps)

    active_cues = [c for c in sorted(cues, key=lambda x: x["start"]) if c["asset_path"] in decoded_assets]
    if not active_cues:
        return None, 0

    total_frames = max(1, int(math.ceil(float(total_duration) * fps)))
    os.makedirs(os.path.dirname(output_mov_path), exist_ok=True)

    blank_arr = np.zeros((canvas_px, canvas_px, 4), dtype=np.uint8)
    blank_frame = av.VideoFrame.from_ndarray(blank_arr, format="rgba")

    cue_idx = 0
    num_cues = len(active_cues)

    with av.open(output_mov_path, mode="w", format="mov") as out_container:
        stream = out_container.add_stream("qtrle", rate=fps)
        stream.width = canvas_px
        stream.height = canvas_px
        stream.pix_fmt = "argb"

        for frame_num in range(total_frames):
            t = frame_num / fps
            while cue_idx < num_cues and t >= active_cues[cue_idx]["end"]:
                cue_idx += 1

            if cue_idx < num_cues and active_cues[cue_idx]["start"] <= t < active_cues[cue_idx]["end"]:
                cue = active_cues[cue_idx]
                elapsed = t - cue["start"]
                remaining = cue["end"] - t
                frames, src_fps = decoded_assets[cue["asset_path"]]

                # Pick animated frame (loops smoothly across the cue)
                if len(frames) > 1:
                    f_idx = int(elapsed * src_fps) % len(frames)
                else:
                    f_idx = 0

                # Elastic spring pop-in (first 0.18s) & quick pop-out (last 0.10s)
                if elapsed < 0.11:
                    p = elapsed / 0.11
                    scale = 0.25 + 0.91 * (1.0 - (1.0 - p) ** 2)  # 0.25 -> 1.16
                elif elapsed < 0.19:
                    p = (elapsed - 0.11) / 0.08
                    scale = 1.16 - 0.16 * p  # settle 1.16 -> 1.00
                elif remaining < 0.09:
                    p = max(0.0, remaining / 0.09)
                    scale = 0.25 + 0.75 * p
                else:
                    # Subtle lively pulse for static glossy emojis, steady 1.0 for GIFs
                    scale = 1.0 + (0.04 * math.sin(elapsed * 6.5) if len(frames) == 1 else 0.0)

                # Smooth floating vertical bob
                bob_amp = emoji_px * (0.045 if len(frames) > 1 else 0.07)
                y_off = int(round(-math.sin(elapsed * 5.2) * bob_amp))

                rgba_arr = _composite_emoji_frame(frames[f_idx], canvas_px, scale, y_off)
                vframe = av.VideoFrame.from_ndarray(rgba_arr, format="rgba")
            else:
                vframe = blank_frame

            vframe.pts = frame_num
            for packet in stream.encode(vframe):
                out_container.mux(packet)

        for packet in stream.encode():
            out_container.mux(packet)

    return output_mov_path, canvas_px
