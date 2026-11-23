from roombuilder.ai.models import ModelInfo
from roombuilder.ai.providers.base import HttpProvider, shape_error


class OpenAICompatProvider(HttpProvider):
    def __init__(self, base_url, api_key, client=None):
        headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
        super().__init__(base_url, headers, client)

    def list_models(self) -> list[ModelInfo]:
        data = self.request("GET", "/models")
        try:
            return [ModelInfo(id=m["id"], vision=None) for m in data["data"]]
        except (KeyError, TypeError):
            raise shape_error() from None
