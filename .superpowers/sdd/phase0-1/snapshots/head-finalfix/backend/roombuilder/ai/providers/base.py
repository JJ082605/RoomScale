from typing import Any, Protocol

import httpx

from roombuilder.ai.models import ModelInfo

TIMEOUT_SECONDS = 10
BAD_SHAPE = "Unexpected response from server."


class ProviderError(Exception):
    pass


class Provider(Protocol):
    def list_models(self) -> list[ModelInfo]: ...


class HttpProvider:
    """Shared HTTP plumbing: maps every transport/HTTP failure to a ProviderError."""

    def __init__(self, base_url: str, headers: dict[str, str], client: httpx.Client | None):
        self.base_url = base_url.rstrip("/")
        self.headers = headers
        self.client = client or httpx.Client()

    def request(self, method: str, path: str, json: Any = None) -> Any:
        try:
            resp = self.client.request(
                method,
                self.base_url + path,
                headers=self.headers,
                json=json,
                timeout=TIMEOUT_SECONDS,
            )
        except httpx.TimeoutException:
            raise ProviderError(f"{self.base_url} didn't respond within {TIMEOUT_SECONDS} s.") from None
        except httpx.TransportError:
            raise ProviderError(
                f"Can't reach {self.base_url}. Is the server running and reachable on your network?"
            ) from None
        except httpx.InvalidURL:
            raise ProviderError(f"The base URL isn't valid: {self.base_url}") from None
        except httpx.HTTPError:
            raise ProviderError(f"Request to {self.base_url} failed.") from None
        if resp.status_code in (401, 403):
            raise ProviderError(f"The server rejected the API key (HTTP {resp.status_code}).")
        if not resp.is_success:
            raise ProviderError(f"HTTP {resp.status_code}: {resp.text[:200]}")
        try:
            return resp.json()
        except ValueError:
            raise ProviderError(BAD_SHAPE) from None


def shape_error() -> ProviderError:
    return ProviderError(BAD_SHAPE)
