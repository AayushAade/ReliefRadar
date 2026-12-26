from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND / ".env", extra="ignore")

    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    groq_api_key: str = ""
    groq_model: str = "openai/gpt-oss-20b"
    ai_daily_limit: int = 800
    ai_per_minute: int = 12
    ai_timeout: float = 8.0

    phone_secret: str = "change-me-in-production"
    webhook_token: str = ""
    allowed_origins: str = "http://localhost:5173"
    data_dir: Path = BACKEND / "var"
    frontend_dir: Path = BACKEND.parent / "frontend/dist"
    max_workspaces: int = 120
    workspace_hours: float = 12


@lru_cache
def settings() -> Settings:
    return Settings()
