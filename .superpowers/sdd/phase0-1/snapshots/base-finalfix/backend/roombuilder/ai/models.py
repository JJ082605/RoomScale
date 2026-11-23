from typing import Literal

from pydantic import BaseModel, Field

ProviderType = Literal["ollama", "openai", "anthropic", "google", "openrouter", "openai_compatible"]

DEFAULT_BASE_URLS: dict[ProviderType, str | None] = {
    "ollama": "http://localhost:11434",
    "openai": "https://api.openai.com/v1",
    "anthropic": "https://api.anthropic.com",
    "google": "https://generativelanguage.googleapis.com/v1beta/openai",
    "openrouter": "https://openrouter.ai/api/v1",
    "openai_compatible": None,
}


class ProviderProfile(BaseModel):
    id: str
    name: str = Field(min_length=1, max_length=60)
    type: ProviderType
    base_url: str
    has_api_key: bool


class ModelInfo(BaseModel):
    id: str
    vision: bool | None = None  # None means unknown


class TestResult(BaseModel):
    __test__ = False  # not a pytest class

    ok: bool
    models: list[ModelInfo] = []
    error: str | None = None
