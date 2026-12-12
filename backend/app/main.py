from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from sqlalchemy import text
from starlette.middleware.base import BaseHTTPMiddleware
import os
import logging
from urllib.parse import urlsplit

from .core.security import mask_sensitive_text

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)

def _scrub_sentry_event(event, _hint):
    req = event.get("request")
    if isinstance(req, dict):
        headers = req.get("headers")
        if isinstance(headers, dict):
            for sensitive in ("authorization", "cookie", "x-api-key", "x-api-secret"):
                headers.pop(sensitive, None)
                headers.pop(sensitive.title(), None)
        if isinstance(req.get("data"), str):
            req["data"] = mask_sensitive_text(req["data"])
    if isinstance(event.get("message"), str):
        event["message"] = mask_sensitive_text(event["message"])
    return event


# Initialize Sentry for error tracking (if configured)
if os.getenv("SENTRY_DSN"):
    try:
        import sentry_sdk
        sentry_sdk.init(
            dsn=os.getenv("SENTRY_DSN"),
            send_default_pii=False,
            before_send=_scrub_sentry_event,
            traces_sample_rate=0.2,
        )
    except ImportError:
        logger.warning("sentry-sdk is not installed, skipping Sentry initialization.")

from .config import settings
from .database import engine
from .db_migrations import ensure_additive_columns
from . import models
from .routers import auth, upload, chat, profile, itr, payment, ais
from .main_limiter import limiter
from .services.eri_service import check_and_log_unverified_endpoints

# Create DB tables and apply non-destructive additive column migrations
try:
    models.Base.metadata.create_all(bind=engine)
    ensure_additive_columns(engine)
except Exception as e:
    logger.warning(f"Could not initialize DB tables on startup: {e}")

# Warn about unverified Sandbox endpoints at module load
check_and_log_unverified_endpoints()

@asynccontextmanager
async def lifespan(_app: FastAPI):
    check_and_log_unverified_endpoints()
    yield


app = FastAPI(
    title=f"{settings.PROJECT_NAME} API",
    description="API for the ITR Filing Platform and WhatsApp Bot",
    version="1.0.0",
    lifespan=lifespan,
)

# --- Rate Limiting ---
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(SlowAPIMiddleware)

# --- Security Headers Middleware ---
class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-XSS-Protection"] = "1; mode=block"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        response.headers["X-Permitted-Cross-Domain-Policies"] = "none"
        if settings.FRONTEND_URL.startswith("https://"):
            response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        return response

app.add_middleware(SecurityHeadersMiddleware)

# --- CORS (tightened — allow known localhost/project domains + tightly scoped project Vercel previews) ---
origins = {
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "https://taxation-x.vercel.app",
    "https://nextaxx3.vercel.app",
}
for raw_origin in settings.FRONTEND_URL.split(","):
    parsed_origin = urlsplit(raw_origin.strip())
    if parsed_origin.scheme in {"http", "https"} and parsed_origin.netloc and parsed_origin.username is None:
        origins.add(f"{parsed_origin.scheme}://{parsed_origin.netloc}")

PROJECT_VERCEL_ORIGIN_REGEX = (
    r"^https://(?:frontend(?:-[a-z0-9-]+)?-akashyatinjains-projects"
    r"|taxva(?:-[a-z0-9-]+)?|taxation-x(?:-[a-z0-9-]+)?)\.vercel\.app$"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=sorted(origins),
    allow_origin_regex=PROJECT_VERCEL_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Idempotency-Key", "Accept"],
)

@app.get("/")
async def root():
    return {"message": f"Welcome to {settings.PROJECT_NAME} API"}

@app.get("/health")
async def health_check():
    return {"status": "healthy"}


@app.get("/health/db")
async def database_health_check():
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {"status": "healthy", "database": engine.dialect.name}
    except Exception as exc:
        logger.error("Database health check failed: %s", exc)
        raise HTTPException(status_code=503, detail="Database connection failed")

app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
app.include_router(upload.router, prefix="/api/upload", tags=["upload"])
app.include_router(chat.router, prefix="/api/chat", tags=["chat"])
app.include_router(profile.router, prefix="/api/profile", tags=["profile"])
app.include_router(itr.router)
app.include_router(payment.router)
app.include_router(ais.router)

from .routers import tax
from .tax_engine import router as tax_engine_router
app.include_router(tax.router)
app.include_router(tax_engine_router.router)

