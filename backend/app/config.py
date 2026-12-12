import os
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.core.brand import COMPANY_NAME

# Create base dir for sqlite
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_DB_URL = f"sqlite:///{os.path.join(BASE_DIR, 'ofs_tax.db')}"

class Settings(BaseSettings):
    PROJECT_NAME: str = COMPANY_NAME
    # Fallback to sqlite if postgres is not provided in env
    DATABASE_URL: str = os.getenv("DATABASE_URL", DEFAULT_DB_URL)
    REDIS_URL: str = "redis://localhost:6379/0"
    
    # SECURITY: Must be set via environment variable. No hardcoded fallback.
    JWT_SECRET_KEY: str = ""
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7 # 7 days
    
    GEMINI_API_KEY: str = ""
    
    # External APIs for PAN Verification / E-Filing
    EXTERNAL_API_KEY: str = ""
    EXTERNAL_API_SECRET: str = ""
    SANDBOX_BASE_URL: str = "https://api.sandbox.co.in"
    SANDBOX_AUTH_ENDPOINT: str = "/authenticate"
    SANDBOX_PAN_VERIFY_ENDPOINT: str = "/kyc/pan/verify"
    SANDBOX_GENERATE_OTP_ENDPOINT: str = ""
    SANDBOX_PREFILL_ENDPOINT: str = ""
    SANDBOX_SUBMIT_ENDPOINT: str = ""
    SANDBOX_EVERIFY_ENDPOINT: str = ""
    SANDBOX_STATUS_ENDPOINT: str = ""
    
    # Demonstration Mode (when False, strict honest errors are raised; when True, safe simulation fallbacks are allowed)
    DEMO_MODE: bool = False
    
    # PayU merchant credentials are provided by the deployment environment.
    PAYU_KEY: str = ""
    PAYU_SALT: str = ""
    PAYU_ENV: str = "test"  # test or prod
    PAYU_TEST_URL: str = "https://test.payu.in/_payment"
    PAYU_PROD_URL: str = "https://secure.payu.in/_payment"
    BACKEND_URL: str = os.getenv("BACKEND_URL", "http://localhost:8000")
    FRONTEND_URL: str = os.getenv("FRONTEND_URL", "http://localhost:3000")
    
    # OAuth web client ID used as the audience when verifying Google ID tokens.
    GOOGLE_CLIENT_ID: str = ""
    
    @field_validator("JWT_SECRET_KEY")
    @classmethod
    def jwt_secret_must_be_set(cls, v: str) -> str:
        if not v or v == "super_secret_jwt_key_for_development":
            raise ValueError(
                "CRITICAL: JWT_SECRET_KEY is not set or is using the insecure default. "
                "Set a strong random secret in your .env file. "
                "Generate one with: python -c \"import secrets; print(secrets.token_urlsafe(64))\""
            )
        return v
    
    model_config = SettingsConfigDict(
        env_file=(os.path.join(BASE_DIR, ".env"), ".env"),
        extra="ignore",
        hide_input_in_errors=True,
    )

settings = Settings()
