from roombuilder.ai.models import ModelInfo
from roombuilder.ai.providers.base import HttpProvider, shape_error


class AnthropicProvider(HttpProvider):
    def __init__(self, base_url, api_key, client=None):
        headers = {"anthropic-version": "2023-06-01"}
        if api_key:
            headers["x-api-key"] = api_key
        super().__init__(base_url, headers, client)

    def list_models(self) -> list[ModelInfo]:
        data = self.request("GET", "/v1/models")
        try:
            return [ModelInfo(id=m["id"], vision=True) for m in data["data"]]
        except (KeyError, TypeError):
            raise shape_error() from None
