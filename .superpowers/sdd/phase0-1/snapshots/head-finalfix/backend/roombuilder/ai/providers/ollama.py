from roombuilder.ai.models import ModelInfo
from roombuilder.ai.providers.base import HttpProvider, shape_error


class OllamaProvider(HttpProvider):
    def __init__(self, base_url, api_key=None, client=None):
        headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
        super().__init__(base_url, headers, client)

    def list_models(self) -> list[ModelInfo]:
        tags = self.request("GET", "/api/tags")
        try:
            names = [m["name"] for m in tags["models"]]
            return [ModelInfo(id=n, vision=self._vision(n)) for n in names]
        except (KeyError, TypeError):
            raise shape_error() from None

    def _vision(self, name: str) -> bool | None:
        info = self.request("POST", "/api/show", json={"model": name})
        caps = info.get("capabilities") if isinstance(info, dict) else None
        return None if caps is None else "vision" in caps
