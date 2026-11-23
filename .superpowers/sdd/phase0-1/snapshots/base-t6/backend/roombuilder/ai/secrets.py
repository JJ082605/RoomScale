import keyring
from keyring.errors import KeyringError, PasswordDeleteError

SERVICE = "room-builder"


class SecretStoreError(Exception):
    pass


def _fail(exc: Exception) -> SecretStoreError:
    # Report only the exception type: its text could in principle echo the key.
    return SecretStoreError(f"keyring unavailable ({type(exc).__name__})")


def set_api_key(profile_id: str, key: str) -> None:
    try:
        keyring.set_password(SERVICE, profile_id, key)
    except KeyringError as exc:
        raise _fail(exc) from None


def get_api_key(profile_id: str) -> str | None:
    try:
        return keyring.get_password(SERVICE, profile_id)
    except KeyringError as exc:
        raise _fail(exc) from None


def delete_api_key(profile_id: str) -> None:
    try:
        keyring.delete_password(SERVICE, profile_id)
    except PasswordDeleteError:
        pass
    except KeyringError as exc:
        raise _fail(exc) from None
