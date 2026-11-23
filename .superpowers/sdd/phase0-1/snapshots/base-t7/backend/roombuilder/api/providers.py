import sqlite3
from typing import Self

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, model_validator

from roombuilder.ai.models import DEFAULT_BASE_URLS, ProviderProfile, ProviderType, TestResult
from roombuilder.ai.profiles import ProfileStore
from roombuilder.ai.providers import ProviderError, make_provider
from roombuilder.ai.secrets import SecretStoreError, get_api_key
from roombuilder.api.settings import get_conn

router = APIRouter()


class ProfileCreate(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    type: ProviderType
    base_url: str | None = None
    api_key: str | None = None

    @model_validator(mode="after")
    def _need_base_url(self) -> Self:
        if not (self.base_url or DEFAULT_BASE_URLS[self.type]):
            raise ValueError("base_url is required for this provider type")
        return self


class ProfileUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=60)
    base_url: str | None = None
    api_key: str | None = None


class ProfileResult(BaseModel):
    profile: ProviderProfile
    warning: str | None


def get_store(conn: sqlite3.Connection = Depends(get_conn)) -> ProfileStore:
    return ProfileStore(conn)


@router.get("/providers")
def list_providers(store: ProfileStore = Depends(get_store)) -> list[ProviderProfile]:
    return store.list()


@router.post("/providers")
def create_provider(body: ProfileCreate, store: ProfileStore = Depends(get_store)) -> ProfileResult:
    profile, warning = store.create(body.name, body.type, body.base_url, body.api_key)
    return ProfileResult(profile=profile, warning=warning)


@router.put("/providers/{id}")
def update_provider(
    id: str, body: ProfileUpdate, store: ProfileStore = Depends(get_store)
) -> ProfileResult:
    try:
        profile, warning = store.update(id, body.name, body.base_url, body.api_key)
    except KeyError:
        raise HTTPException(404, "Unknown provider profile") from None
    return ProfileResult(profile=profile, warning=warning)


@router.delete("/providers/{id}", status_code=204)
def delete_provider(id: str, store: ProfileStore = Depends(get_store)) -> Response:
    try:
        store.delete(id)
    except KeyError:
        raise HTTPException(404, "Unknown provider profile") from None
    return Response(status_code=204)


@router.post("/providers/{id}/test")
def test_provider(id: str, request: Request, store: ProfileStore = Depends(get_store)) -> TestResult:
    try:
        profile = store.get(id)
    except KeyError:
        raise HTTPException(404, "Unknown provider profile") from None
    try:
        api_key = get_api_key(id)
        # app.state.http_transport lets tests inject httpx.MockTransport.
        transport = getattr(request.app.state, "http_transport", None)
        with httpx.Client(transport=transport) as client:
            models = make_provider(profile, api_key, client).list_models()
    except (ProviderError, SecretStoreError) as exc:
        return TestResult(ok=False, error=str(exc))
    return TestResult(ok=True, models=models)
