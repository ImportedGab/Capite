"""Tests for Tagalog/Taglish transcript post-processing and hallucination scrubbing."""


def test_merge_fragmented_hyphenated_tagalog_words():
    from transcript_postprocess import merge_fragmented_words

    words = [
        {"word": " Sige", "start": 0.0, "end": 0.4},
        {"word": " mag", "start": 0.45, "end": 0.6},
        {"word": "-", "start": 0.6, "end": 0.65},
        {"word": "ingat", "start": 0.65, "end": 0.95},
        {"word": " ka", "start": 1.0, "end": 1.2},
        {"word": "!", "start": 1.2, "end": 1.22},
    ]
    merged = merge_fragmented_words(words)
    assert [w["word"] for w in merged] == ["Sige", "mag-ingat", "ka!"]
    assert merged[1]["start"] == 0.45
    assert merged[1]["end"] == 0.95


def test_merge_taglish_prefix_and_apostrophe_clitics():
    from transcript_postprocess import merge_fragmented_words

    words = [
        {"word": " i", "start": 0.0, "end": 0.1},
        {"word": "-try", "start": 0.1, "end": 0.4},
        {"word": " mo", "start": 0.45, "end": 0.6},
        {"word": " '", "start": 0.65, "end": 0.68},
        {"word": "yung", "start": 0.68, "end": 0.95},
        {"word": " don", "start": 1.0, "end": 1.15},
        {"word": "'t", "start": 1.15, "end": 1.25},
    ]
    merged = merge_fragmented_words(words)
    assert [w["word"] for w in merged] == ["i-try", "mo", "'yung", "don't"]


def test_merge_does_not_glue_pre_stripped_normal_words():
    from transcript_postprocess import merge_fragmented_words

    words = [
        {"word": "Hello", "start": 0.0, "end": 0.4},
        {"word": "world", "start": 0.45, "end": 0.9},
        {"word": "sige", "start": 0.95, "end": 1.3},
    ]
    merged = merge_fragmented_words(words)
    assert [w["word"] for w in merged] == ["Hello", "world", "sige"]


def test_hallucination_scrubber_filters_phantom_outros_and_loops():
    from transcript_postprocess import clean_transcript_segments

    segments = [
        {
            "start": 0.0,
            "end": 1.5,
            "text": "Sige, grabe sobrang sulit nito!",
            "no_speech_prob": 0.05,
            "avg_logprob": -0.2,
            "words": [
                {"word": " Sige", "start": 0.0, "end": 0.3},
                {"word": ",", "start": 0.3, "end": 0.32},
                {"word": " grabe", "start": 0.35, "end": 0.65},
                {"word": " sobrang", "start": 0.7, "end": 1.0},
                {"word": " sulit", "start": 1.05, "end": 1.3},
                {"word": " nito", "start": 1.32, "end": 1.5},
                {"word": "!", "start": 1.5, "end": 1.52},
            ],
        },
        {
            "start": 2.0,
            "end": 3.5,
            "text": "Salamat sa panonood!",
            "no_speech_prob": 0.75,
            "avg_logprob": -1.1,
            "words": [],
        },
        {
            "start": 3.6,
            "end": 4.2,
            "text": "Subtitles by Amara.org community",
            "no_speech_prob": 0.1,
            "avg_logprob": -0.2,
            "words": [],
        },
        {
            "start": 4.3,
            "end": 5.5,
            "text": "na na na na na na",
            "no_speech_prob": 0.3,
            "avg_logprob": -0.5,
            "words": [],
        },
    ]
    cleaned = clean_transcript_segments(segments)
    assert len(cleaned) == 1
    assert cleaned[0]["text"] == "Sige, grabe sobrang sulit nito!"
    assert "no_speech_prob" not in cleaned[0]
    assert "avg_logprob" not in cleaned[0]


def test_real_confident_outro_is_preserved():
    from transcript_postprocess import clean_transcript_segments

    segments = [
        {
            "start": 10.0,
            "end": 12.0,
            "text": "Salamat sa panonood!",
            "no_speech_prob": 0.02,
            "avg_logprob": -0.15,
            "words": [
                {"word": " Salamat", "start": 10.0, "end": 10.6},
                {"word": " sa", "start": 10.7, "end": 10.9},
                {"word": " panonood!", "start": 11.0, "end": 12.0},
            ],
        }
    ]
    cleaned = clean_transcript_segments(segments)
    assert len(cleaned) == 1
    assert cleaned[0]["text"] == "Salamat sa panonood!"


def test_filipino_code_recognized_as_latin():
    from subtitle_utils import is_latin_language

    assert is_latin_language("tl") is True
    assert is_latin_language("fil") is True
