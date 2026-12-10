import asyncio
import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from starlette.exceptions import HTTPException as StarletteHTTPException

from .cohort import cohort_loop
from .config import FRONTEND_DIR, JWT_SECRET
from .errors import ERROR_TEXT
from .security import assert_jwt_secret
from .database import engine, init_db
from .routers import auth, progress

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(_: FastAPI):
    assert_jwt_secret(JWT_SECRET)
    init_db()
    task = asyncio.create_task(cohort_loop())
    yield
    task.cancel()


_docs = os.getenv("ALFABETICA_DOCS") == "1"

app = FastAPI(
    title="АЛФАБЭТИКА API",
    lifespan=lifespan,
    docs_url="/api/docs" if _docs else None,
    redoc_url=None,
    openapi_url="/api/openapi.json" if _docs else None,
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; "
        "img-src 'self' data:; "
        "media-src 'self'; "
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
        "font-src 'self' https://fonts.gstatic.com; "
        "script-src 'self'; "
        "connect-src 'self'; "
        "frame-ancestors 'none'; "
        "base-uri 'self'; "
        "form-action 'self'"
    )
    return response


# Фронтенд ждёт ошибки в виде {"error": "текст для ребёнка"}.
@app.exception_handler(StarletteHTTPException)
async def http_error(_: Request, exc: StarletteHTTPException):
    detail = exc.detail if isinstance(exc.detail, str) else "Request failed."
    body = {"error": detail}
    code = getattr(exc, "code", None)
    if code:
        body["code"] = code
        body["error"] = ERROR_TEXT.get(code, detail)
    return JSONResponse(body, status_code=exc.status_code, headers=getattr(exc, "headers", None))


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError):
    first = exc.errors()[0] if exc.errors() else {}
    if first.get("type") == "missing":
        code = "missing_fields"
    elif first.get("type") in {"dict_type", "string_type", "json_invalid"}:
        code = "bad_payload"
    else:
        raw = str(first.get("msg", "")).removeprefix("Value error, ")
        code = raw if raw in ERROR_TEXT else "bad_payload"
    return JSONResponse({"error": ERROR_TEXT[code], "code": code}, status_code=400)


@app.get("/api/health", tags=["service"])
def health():
    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))
    return {"ok": True}


app.include_router(auth.router, prefix="/api")
app.include_router(progress.router, prefix="/api")

if FRONTEND_DIR.is_dir():
    app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
