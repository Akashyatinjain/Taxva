from datetime import datetime, timedelta, timezone
from typing import Optional
import re
import uuid
import jwt
from passlib.context import CryptContext
from ..config import settings

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Precomputed bcrypt hash used for constant-time timing mitigation when an email is unknown.
_DUMMY_PASSWORD_HASH = pwd_context.hash("taxva-constant-time-dummy-password-guard")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def verify_dummy_password(plain_password: str) -> None:
    try:
        pwd_context.verify(plain_password, _DUMMY_PASSWORD_HASH)
    except Exception:
        pass


def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    now = datetime.now(timezone.utc)
    if expires_delta:
        expire = now + expires_delta
    else:
        expire = now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.setdefault("iat", now)
    to_encode.setdefault("jti", uuid.uuid4().hex)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def mask_pan(pan: Optional[str]) -> str:
    if not pan:
        return "—"
    cleaned = pan.strip().upper()
    if len(cleaned) != 10:
        return "****"
    return f"{cleaned[:2]}****{cleaned[-2:]}"


def mask_sensitive_text(value: Optional[str]) -> str:
    if not value:
        return ""
    masked = re.sub(r"\b([A-Z]{5}[0-9]{4}[A-Z])\b", lambda m: mask_pan(m.group(1)), value)
    masked = re.sub(r"\b\d{4}\s?\d{4}\s?\d{4}\b", "XXXX-XXXX-XXXX", masked)
    return masked
