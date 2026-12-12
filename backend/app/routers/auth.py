from fastapi import APIRouter, Depends, HTTPException, status, Request
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from sqlalchemy import func
from sqlalchemy.orm import Session
from datetime import timedelta
import jwt
import logging
import requests
import secrets
from cachecontrol import CacheControl
from google.oauth2 import id_token as google_id_token
from google.auth.transport import requests as google_requests

from .. import models, schemas
from ..database import get_db
from ..core import security
from ..config import settings

logger = logging.getLogger(__name__)

# Reuse Google's public certificates for the lifetime set by its HTTP cache headers.
_google_request_adapter = google_requests.Request(session=CacheControl(requests.Session()))

router = APIRouter()

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="api/auth/login")
oauth2_scheme_optional = OAuth2PasswordBearer(tokenUrl="api/auth/login", auto_error=False)

# Rate limiter (imported from main.py where it's initialized)
from ..main_limiter import limiter


def _normalize_email(email: str) -> str:
    return email.strip().lower()


def _find_user_by_email(db: Session, email: str) -> models.User | None:
    normalized = _normalize_email(email)
    return db.query(models.User).filter(func.lower(models.User.email) == normalized).first()


def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
        email: str = payload.get("sub")
        if email is None:
            raise credentials_exception
        token_data = schemas.TokenData(email=_normalize_email(email))
    except jwt.InvalidTokenError:
        raise credentials_exception

    user = _find_user_by_email(db, token_data.email)
    if user is None:
        raise credentials_exception
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is deactivated.",
        )
    return user


def get_optional_current_user(token: str = Depends(oauth2_scheme_optional), db: Session = Depends(get_db)):
    """
    Returns the authenticated user if a valid Bearer token is provided, or None if guest/unauthenticated.
    """
    if not token:
        return None
    try:
        payload = jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
        email: str = payload.get("sub")
        if email is None:
            return None
        user = _find_user_by_email(db, email)
        if not user or not user.is_active:
            return None
        return user
    except Exception:
        return None


@router.post("/register", response_model=schemas.UserRegisterOut)
@limiter.limit("3/minute")
def register_user(request: Request, user: schemas.UserCreate, db: Session = Depends(get_db)):
    if len(user.password) < 8 or len(user.password.encode("utf-8")) > 72:
        raise HTTPException(status_code=422, detail="Use at least 8 characters and at most 72 UTF-8 bytes for your password.")

    cleaned_name = user.full_name.strip() if user.full_name is not None else None
    if user.full_name is not None and len(cleaned_name) < 2:
        raise HTTPException(status_code=422, detail="Please enter your full name (at least 2 characters).")

    normalized_email = _normalize_email(str(user.email))
    db_user = _find_user_by_email(db, normalized_email)
    if db_user:
        raise HTTPException(status_code=400, detail="Email already registered")

    hashed_password = security.get_password_hash(user.password)
    new_user = models.User(
        email=normalized_email,
        full_name=cleaned_name,
        hashed_password=hashed_password,
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = security.create_access_token(
        data={"sub": new_user.email}, expires_delta=access_token_expires
    )
    return {
        "id": new_user.id,
        "email": new_user.email,
        "full_name": new_user.full_name,
        "is_active": new_user.is_active,
        "created_at": new_user.created_at,
        "access_token": access_token,
        "token_type": "bearer",
        "user": new_user,
    }


@router.post("/login", response_model=schemas.Token)
@limiter.limit("5/minute")
def login_for_access_token(request: Request, form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    normalized_email = _normalize_email(form_data.username)
    user = _find_user_by_email(db, normalized_email)
    if not user or not security.verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is deactivated.",
        )

    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = security.create_access_token(
        data={"sub": user.email}, expires_delta=access_token_expires
    )
    return {"access_token": access_token, "token_type": "bearer", "user": user}


@router.post("/google", response_model=schemas.Token)
@limiter.limit("10/minute")
def google_login(request: Request, auth_data: schemas.GoogleAuthRequest, db: Session = Depends(get_db)):
    """
    Secure Google Login endpoint.
    Verifies the Firebase ID token server-side before trusting any user data.
    If user doesn't exist, creates them silently. Returns standard JWT token.
    """
    try:
        decoded_token = google_id_token.verify_firebase_token(
            auth_data.id_token,
            _google_request_adapter,
            audience=settings.FIREBASE_PROJECT_ID,
        )
    except Exception:
        logger.warning("Google auth failed: Firebase ID token verification failed")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired Google authentication token. Please try again.",
        )

    if (
        decoded_token.get("iss") != f"https://securetoken.google.com/{settings.FIREBASE_PROJECT_ID}"
        or decoded_token.get("email_verified") is not True
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google sign-in requires a verified email from the configured Firebase project.",
        )

    raw_email = decoded_token.get("email")
    full_name = (decoded_token.get("name") or "Google User").strip() or "Google User"

    if not raw_email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google account does not have an email address.",
        )

    normalized_email = _normalize_email(raw_email)
    user = _find_user_by_email(db, normalized_email)

    if not user:
        # Create shadow account for Google user (password is a randomized impossible hash)
        random_hash = security.get_password_hash(secrets.token_urlsafe(32))
        user = models.User(
            email=normalized_email,
            full_name=full_name,
            hashed_password=random_hash
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    elif not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is deactivated.",
        )

    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = security.create_access_token(
        data={"sub": user.email}, expires_delta=access_token_expires
    )
    return {"access_token": access_token, "token_type": "bearer", "user": user}


@router.get("/me", response_model=schemas.UserOut)
def read_users_me(current_user: models.User = Depends(get_current_user)):
    return current_user

