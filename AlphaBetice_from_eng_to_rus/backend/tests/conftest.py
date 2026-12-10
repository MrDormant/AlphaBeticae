import os
from pathlib import Path

DB = Path(os.environ.get("TEMP", ".")) / "alfa-stage1-test.db"
if DB.exists():
    DB.unlink()
os.environ["JWT_SECRET"] = "test-secret-that-is-at-least-32-characters"
os.environ["DATABASE_URL"] = "sqlite:///" + DB.as_posix()
os.environ.pop("ALFABETICA_DOCS", None)
