import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from starlette.exceptions import HTTPException as StarletteHTTPException

from .cohort import cohort_loop
from .config import FRONTEND_DIR, JWT_SECRET
from .database import engine, init_db
from .routers import auth, progress

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("alfabetica")


@asynccontextmanager
async def lifespan(_: FastAPI):
    if JWT_SECRET == "dev-secret-change-me":
        log.warning("JWT_SECRET не задан, используется небезопасный ключ для разработки")
    init_db()
    task = asyncio.create_task(cohort_loop())
    yield
    task.cancel()


app = FastAPI(
    title="АЛФАБЭТИКА API",
    lifespan=lifespan,
    docs_url="/api/docs",
    redoc_url=None,
    openapi_url="/api/openapi.json",
)


# Фронтенд ждёт ошибки в виде {"error": "текст для ребёнка"}.
@app.exception_handler(StarletteHTTPException)
async def http_error(_: Request, exc: StarletteHTTPException):
    return JSONResponse({"error": exc.detail}, status_code=exc.status_code, headers=getattr(exc, "headers", None))


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError):
    first = exc.errors()[0] if exc.errors() else {}
    message = str(first.get("msg", "Неверные данные")).removeprefix("Value error, ")
    if first.get("type") == "missing":
        message = "Заполните логин и пароль"
    elif first.get("type") in {"dict_type", "string_type", "json_invalid"}:
        message = "Неверный формат данных"
    return JSONResponse({"error": message}, status_code=400)


@app.get("/api/health", tags=["service"])
def health():
    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))
    return {"ok": True}


app.include_router(auth.router, prefix="/api")
app.include_router(progress.router, prefix="/api")

if FRONTEND_DIR.is_dir():
    app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
