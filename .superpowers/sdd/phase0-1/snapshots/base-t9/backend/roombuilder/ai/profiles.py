import sqlite3
import uuid

from roombuilder.ai import secrets
from roombuilder.ai.models import DEFAULT_BASE_URLS, ProviderProfile, ProviderType


class ProfileStore:
    def __init__(self, conn: sqlite3.Connection):
        self.conn = conn
        conn.execute(
            "CREATE TABLE IF NOT EXISTS provider_profiles ("
            "id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, base_url TEXT NOT NULL)"
        )
        conn.commit()

    def _has_key(self, profile_id: str) -> bool:
        try:
            return secrets.get_api_key(profile_id) is not None
        except secrets.SecretStoreError:
            return False

    def _profile(self, row) -> ProviderProfile:
        return ProviderProfile(
            id=row[0], name=row[1], type=row[2], base_url=row[3], has_api_key=self._has_key(row[0])
        )

    def list(self) -> list[ProviderProfile]:
        rows = self.conn.execute(
            "SELECT id, name, type, base_url FROM provider_profiles ORDER BY rowid"
        ).fetchall()
        return [self._profile(r) for r in rows]

    def get(self, id: str) -> ProviderProfile:
        row = self.conn.execute(
            "SELECT id, name, type, base_url FROM provider_profiles WHERE id = ?", (id,)
        ).fetchone()
        if row is None:
            raise KeyError(id)
        return self._profile(row)

    def _store_key(self, id: str, api_key: str) -> str | None:
        try:
            if api_key:
                secrets.set_api_key(id, api_key)
            else:
                secrets.delete_api_key(id)
        except secrets.SecretStoreError as exc:
            return f"Profile saved, but the API key could not be stored in the OS keyring: {exc}"
        return None

    def create(
        self, name: str, type: ProviderType, base_url: str | None, api_key: str | None
    ) -> tuple[ProviderProfile, str | None]:
        base_url = base_url or DEFAULT_BASE_URLS[type]
        if not base_url:
            raise ValueError("base_url is required for this provider type")
        id = uuid.uuid4().hex
        self.conn.execute(
            "INSERT INTO provider_profiles (id, name, type, base_url) VALUES (?, ?, ?, ?)",
            (id, name, type, base_url),
        )
        self.conn.commit()
        warning = self._store_key(id, api_key) if api_key else None
        return self.get(id), warning

    def update(
        self,
        id: str,
        name: str | None = None,
        base_url: str | None = None,
        api_key: str | None = None,
    ) -> tuple[ProviderProfile, str | None]:
        current = self.get(id)  # KeyError if unknown
        self.conn.execute(
            "UPDATE provider_profiles SET name = ?, base_url = ? WHERE id = ?",
            (name or current.name, base_url or current.base_url, id),
        )
        self.conn.commit()
        # None leaves the key unchanged; "" removes it.
        warning = self._store_key(id, api_key) if api_key is not None else None
        return self.get(id), warning

    def delete(self, id: str) -> None:
        self.get(id)  # KeyError if unknown
        self.conn.execute("DELETE FROM provider_profiles WHERE id = ?", (id,))
        self.conn.commit()
        try:
            secrets.delete_api_key(id)
        except secrets.SecretStoreError:
            pass
