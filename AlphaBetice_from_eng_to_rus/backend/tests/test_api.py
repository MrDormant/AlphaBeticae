from fastapi.testclient import TestClient

from app.database import SessionLocal
from app.main import app
from app.models import AuthHit, CohortSnapshot, ProfileStats, Progress, User
from app.security import hash_password


def _clear_people():
    db = SessionLocal()
    try:
        db.query(CohortSnapshot).delete()
        db.query(ProfileStats).delete()
        db.query(Progress).delete()
        db.query(AuthHit).delete()
        db.query(User).delete()
        db.commit()
    finally:
        db.close()


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


def _register(client, login, password="forest1"):
    response = client.post("/api/register", json={"login": login, "password": password})
    assert response.status_code == 201, response.text
    return response.json()["token"]


def _save(client, token):
    response = client.put("/api/progress", headers=_auth(token), json={"data": {
        "done": {"l1": 2},
        "metrics": {"sessions": [{
            "id": "l1", "at": "2026-12-10T12:00:00", "completed": True,
            "durationMs": 10000, "corrects": 2, "mistakes": 0, "avgReactionMs": 800,
        }]},
    }})
    assert response.status_code == 200, response.text


def test_register_login_and_english_errors():
    with TestClient(app) as client:
        short = client.post("/api/register", json={"login": "kid", "password": "1234"})
        assert short.status_code == 400
        assert short.json()["code"] == "password_short"
        assert "короче" not in short.json()["error"]

        token = _register(client, "lisa")
        me = client.get("/api/me", headers=_auth(token))
        assert me.status_code == 200
        assert me.json()["login"] == "lisa"

        again = client.post("/api/register", json={"login": "lisa", "password": "forest1"})
        assert again.status_code == 400
        assert again.json()["code"] == "register_failed"
        assert "занят" not in again.json()["error"].lower()
        assert "taken" not in again.json()["error"].lower()

        client.post("/api/logout", headers=_auth(token))
        assert client.get("/api/me", headers=_auth(token)).status_code == 401

        logged = client.post("/api/login", json={"login": "lisa", "password": "forest1"})
        assert logged.status_code == 200
        assert client.get("/api/docs").status_code == 404


def test_old_short_password_still_signs_in():
    with TestClient(app) as client:
        db = SessionLocal()
        try:
            user = User(login="oldkid", password_hash=hash_password("1234"))
            user.progress = Progress(data={})
            db.add(user)
            db.commit()
        finally:
            db.close()
        response = client.post("/api/login", json={"login": "oldkid", "password": "1234"})
        assert response.status_code == 200


def test_login_is_limited_per_name():
    with TestClient(app) as client:
        _register(client, "patient")
        statuses = [
            client.post("/api/login", json={"login": "patient", "password": "wrongg"}).status_code
            for _ in range(8)
        ]
        assert statuses[:7] == [401] * 7
        assert statuses[7] == 429
        blocked = client.post("/api/login", json={"login": "patient", "password": "forest1"})
        assert blocked.status_code == 429
        assert blocked.json()["code"] == "rate_limited"
        neighbor = _register(client, "neighbor")
        assert client.get("/api/me", headers=_auth(neighbor)).status_code == 200


def test_class_averages_wait_for_five_students():
    _clear_people()
    with TestClient(app) as client:
        tokens = []
        for index in range(4):
            token = _register(client, f"pupil{index}")
            _save(client, token)
            tokens.append(token)
        hidden = client.get("/api/analytics", headers=_auth(tokens[0]))
        assert hidden.status_code == 200
        assert hidden.json()["available"] is False
        assert hidden.json()["snapshots"] == []
        assert hidden.json()["min_users"] == 5

        guest = client.get("/api/analytics")
        assert guest.status_code == 401

        fifth = _register(client, "pupil4")
        _save(client, fifth)
        shown = client.get("/api/analytics", headers=_auth(fifth))
        body = shown.json()
        assert body["available"] is True
        assert body["snapshots"]
        assert body["snapshots"][0]["users"] is None
        assert body["snapshots"][0]["avg_motivation"] is not None
