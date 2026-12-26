from __future__ import annotations

import contextlib
import os
import secrets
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

    phone_secret: str = ""
    webhook_token: str = ""
    trusted_proxies: int | None = None  # Proxies in front of the server. None: not known.
    allowed_origins: str = "http://localhost:5173"
    data_dir: Path = BACKEND / "var"
    frontend_dir: Path = BACKEND.parent / "frontend/dist"
    max_workspaces: int = 120
    workspace_hours: float = 12


def _own_key(folder: Path) -> str:
    """A random key made on first start and kept with the data, readable by this user only.

    Phone numbers have few digits, so a hash made with a key that others know can be undone by trying every number.
    """
    path = folder / "phone.key"
    folder.mkdir(parents=True, exist_ok=True)
    with contextlib.suppress(FileExistsError), os.fdopen(os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w") as f:
        f.write(secrets.token_urlsafe(32))
    return path.read_text()


@lru_cache
def settings() -> Settings:
    found = Settings()
    found.phone_secret = found.phone_secret or _own_key(found.data_dir)
    return found
