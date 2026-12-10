import re
from pathlib import Path

import pytest

from app.progress_guard import sanitize_progress
from app.security import PUBLISHED_JWT_SECRETS, assert_jwt_secret
from app.stats import summarize

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "frontend" / "js" / "data.js"
AUDIO = ROOT / "frontend" / "assets"


def test_published_secrets_are_rejected():
    with pytest.raises(RuntimeError):
        assert_jwt_secret("dev-secret-change-me")
    with pytest.raises(RuntimeError):
        assert_jwt_secret("change-me-to-a-long-random-string")
    with pytest.raises(RuntimeError):
        assert_jwt_secret("замените-на-длинную-случайную-строку")
    with pytest.raises(RuntimeError):
        assert_jwt_secret("short-secret")
    assert_jwt_secret("test-secret-that-is-at-least-32-characters")
    assert "change-me-to-a-long-random-string" in PUBLISHED_JWT_SECRETS


def test_progress_is_clamped_and_unlock_is_ignored():
    clean = sanitize_progress({
        "done": {"l1": 99, "l9": 3, "nope": 2},
        "unlockAll": True,
        "cubeScore": 99999,
        "metrics": {"sessions": [{
            "id": "l1",
            "at": "t",
            "completed": True,
            "durationMs": 999999999,
            "corrects": 500,
            "mistakes": 0,
            "avgReactionMs": 1,
        }]},
    })
    assert clean["done"] == {"l1": 3}
    assert clean["unlockAll"] is False
    assert clean["cubeScore"] == 2000
    session = clean["metrics"]["sessions"][0]
    assert session["avgReactionMs"] == 150
    assert session["corrects"] == 80
    assert session["durationMs"] == 2 * 60 * 60 * 1000


def test_long_sitting_does_not_raise_motivation():
    summary = summarize({
        "done": {"l1": 3, "l2": 2},
        "metrics": {"sessions": [{
            "completed": True,
            "durationMs": 120000,
            "corrects": 8,
            "mistakes": 2,
            "avgReactionMs": 1500,
            "avgAnswerMs": 2400,
        }]},
    })
    # 35 + 30*(2/5) + 20*0.8 + 10, without a bonus for a long session.
    assert summary["motivation_score"] == 73
    assert summary["accuracy"] == 0.8
    assert summary["reaction_ms"] == 1500


def test_recorded_syllables_exist_and_three_gaps_are_named():
    text = DATA.read_text(encoding="utf-8")
    block = text.split("const SYL_AUDIO = {", 1)[1].split("};", 1)[0]
    present = set(re.findall(r"\b([A-Z]{2})\s*:", block))
    expected = {c + v for c in "NTKS" for v in "AOEYIU"}
    assert expected - present == {"KE", "KY", "SY"}
    for key in present:
        file_name = re.search(rf"{key}\s*:\s*'([^']+)'", block).group(1).split("?", 1)[0]
        assert (AUDIO / file_name.removeprefix("assets/")).is_file(), file_name
    assert (AUDIO / "audio" / "vowels" / "y.wav").is_file()
    assert "Y: 'assets/audio/vowels/y.wav'" in text
