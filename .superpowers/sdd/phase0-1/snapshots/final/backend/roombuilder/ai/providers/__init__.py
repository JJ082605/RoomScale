import httpx

from roombuilder.ai.models import ProviderProfile
from roombuilder.ai.providers.anthropic import AnthropicProvider
from roombuilder.ai.providers.base import Provider, ProviderError
from roombuilder.ai.providers.ollama import OllamaProvider
from roombuilder.ai.providers.openai_compat import OpenAICompatProvider

__all__ = ["Provider", "ProviderError", "make_provider"]


def make_provider(
    profile: ProviderProfile, api_key: str | None, client: httpx.Client | None = None
) -> Provider:
    if profile.type == "ollama":
        return OllamaProvider(profile.base_url, api_key, client)
    if profile.type == "anthropic":
        return AnthropicProvider(profile.base_url, api_key, client)
    return OpenAICompatProvider(profile.base_url, api_key, client)
