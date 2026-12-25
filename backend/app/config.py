from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://kspo:kspo@localhost:5432/kspo"
    raw_dir: Path = ROOT / "data" / "raw"

    # 비어 있으면 규칙 해석만 쓴다
    anthropic_api_key: str = ""
    claude_model: str = "claude-haiku-5-5"
    daily_budget_usd: float = 0.5

    client_hash_salt: str = "change-me"
    # https로 공개할 때 true로 바꾼다
    cookie_secure: bool = False
    inquiry_retention_days: int = 30
    posts_per_day: int = 5
    writes_per_hour: int = 40


@lru_cache
def get_settings() -> Settings:
    return Settings()
