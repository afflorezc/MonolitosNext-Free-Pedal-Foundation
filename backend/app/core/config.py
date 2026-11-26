from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "Cycling Coach API"
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "qwen2.5:3b"
    ollama_timeout: float = 300.0
    ollama_think: bool = False
    ollama_temperature: float = 0.4
    ollama_num_predict: int = 700
    ollama_num_ctx: int = 4096
    ollama_keep_alive: str = "10m"
    scope_check: bool = True
    max_tool_iterations: int = 3
    max_history_messages: int = 12
    session_ttl_seconds: int = 3600
    cors_origins: str = "*"

    @property
    def cors_origin_list(self) -> list[str]:
        origins = [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]
        return origins or ["*"]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
