"""Обрезает прогресс, который прислал браузер, до границ курса."""

LESSON_IDS = {f"l{n}" for n in range(1, 6)}
MAX_STARS = 3
MAX_SESSIONS = 50
MAX_ATTEMPTS = 80
REACTION_MIN_MS = 150
REACTION_MAX_MS = 120_000
ANSWER_MIN_MS = 150
ANSWER_MAX_MS = 180_000
DURATION_MAX_MS = 2 * 60 * 60 * 1000
CUBE_MAX = 2000


def _bounded_int(value, lo: int, hi: int) -> int | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    number = int(value)
    return max(lo, min(hi, number))


def sanitize_progress(data: dict | None) -> dict:
    raw = data or {}
    done = {}
    for key, stars in (raw.get("done") or {}).items():
        if key not in LESSON_IDS:
            continue
        bounded = _bounded_int(stars, 0, MAX_STARS)
        if bounded:
            done[key] = bounded

    dates = {}
    for key, stamp in (raw.get("dates") or {}).items():
        if key in done and isinstance(stamp, str):
            dates[key] = stamp[:40]

    sessions = []
    incoming = ((raw.get("metrics") or {}).get("sessions")) or []
    for session in incoming[-MAX_SESSIONS:]:
        if not isinstance(session, dict):
            continue
        clean = {
            "id": str(session.get("id") or "")[:32],
            "at": str(session.get("at") or "")[:40],
            "completed": bool(session.get("completed")),
            "durationMs": _bounded_int(session.get("durationMs") or 0, 0, DURATION_MAX_MS) or 0,
            "corrects": _bounded_int(session.get("corrects") or 0, 0, MAX_ATTEMPTS) or 0,
            "mistakes": _bounded_int(session.get("mistakes") or 0, 0, MAX_ATTEMPTS) or 0,
        }
        reaction = _bounded_int(session.get("avgReactionMs"), REACTION_MIN_MS, REACTION_MAX_MS)
        answer = _bounded_int(session.get("avgAnswerMs"), ANSWER_MIN_MS, ANSWER_MAX_MS)
        if reaction is not None:
            clean["avgReactionMs"] = reaction
        if answer is not None:
            clean["avgAnswerMs"] = answer
        sessions.append(clean)

    name = raw.get("name")
    return {
        "done": done,
        "dates": dates,
        "name": name[:32] if isinstance(name, str) else "",
        "unlockAll": bool(raw.get("unlockAll")),
        "sound": raw.get("sound") is not False,
        "cubeScore": _bounded_int(raw.get("cubeScore") or 0, 0, CUBE_MAX) or 0,
        "metrics": {"sessions": sessions},
    }
