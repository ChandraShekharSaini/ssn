from functools import lru_cache
from typing import Annotated, Literal

import json

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: Literal["development", "production", "test"] = "development"
    database_url: str = "postgresql+psycopg://leads:leads@localhost:5432/leads"
    db_pool_size: int = 10
    db_max_overflow: int = 10

    secret_key: SecretStr = Field(min_length=32)
    session_ttl_minutes: int = 60 * 12
    cookie_secure: bool = False
    docs_enabled: bool | None = None  # None = on outside production, off in production
    cors_origins: Annotated[list[str], NoDecode] = ["http://localhost:5173"]

    default_phone_region: str = "IN"
    app_timezone: str = "Asia/Kolkata"  # day/week/month boundaries on the dashboard
    login_rate_limit_attempts: int = 5
    login_rate_limit_window_seconds: int = 300
    idempotency_retention_hours: int = 24
    public_lead_rate_limit_per_minute: int = 20

    @field_validator("environment", mode="before")
    @classmethod
    def _env_name(cls, v: object) -> object:
        return v.strip().strip("\"'").lower() if isinstance(v, str) else v

    @field_validator("database_url")
    @classmethod
    def _psycopg_driver(cls, v: str) -> str:
        v = v.strip().strip("\"'")
        # Hosted Postgres (Neon etc.) hands out postgres:// or postgresql:// URLs;
        # SQLAlchemy would default those to psycopg2, which isn't installed.
        for prefix in ("postgres://", "postgresql://"):
            if v.startswith(prefix):
                return "postgresql+psycopg://" + v[len(prefix):]
        return v

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _parse_origins(cls, v: object) -> object:
        # Accept a JSON list or a plain comma-separated string; drop trailing slashes.
        if isinstance(v, str):
            v = v.strip()
            v = json.loads(v) if v.startswith("[") else v.split(",")
        if isinstance(v, list):
            return [o.strip().strip("\"'").rstrip("/") for o in v if o.strip()]
        return v

    @field_validator("cors_origins")
    @classmethod
    def _no_wildcard(cls, v: list[str]) -> list[str]:
        if "*" in v:
            raise ValueError("Wildcard CORS origin is not allowed")
        return v

    @property
    def show_docs(self) -> bool:
        return self.docs_enabled if self.docs_enabled is not None else not self.is_production

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
