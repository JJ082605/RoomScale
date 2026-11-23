import json
import os
import re
import tempfile
from collections.abc import Callable
from datetime import datetime
from pathlib import Path

from pydantic import BaseModel, ValidationError

from roombuilder.geometry.room import Project

CURRENT_SCHEMA_VERSION = 1
_ID_RE = re.compile(r"^[0-9a-f]{32}$")
MIGRATIONS: dict[int, Callable[[dict], dict]] = {}


class ProjectLoadError(Exception):
    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


class ProjectSummary(BaseModel):
    id: str
    name: str
    updated_at: datetime | None
    error: str | None = None


def project_path(data_dir: Path, id: str) -> Path:
    return Path(data_dir) / "projects" / f"{id}.json"


def save_project(data_dir: Path, project: Project) -> None:
    path = project_path(data_dir, project.id)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=f".{project.id}.", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(project.model_dump_json(indent=2))
        os.replace(tmp, path)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise


def load_project(data_dir: Path, id: str) -> Project:
    path = project_path(data_dir, id)
    unreadable = f"This project file could not be read ({path.name})."
    try:
        text = path.read_text(encoding="utf-8")
    except FileNotFoundError:
        raise
    except UnicodeDecodeError as e:
        raise ProjectLoadError(f"{unreadable} It is not valid JSON.") from e
    except OSError as e:
        raise ProjectLoadError(
            f"This project file could not be read (I/O error: {type(e).__name__})."
        ) from e
    try:
        data = json.loads(text)
    except json.JSONDecodeError as e:
        raise ProjectLoadError(f"{unreadable} It is not valid JSON.") from e
    if not isinstance(data, dict):
        raise ProjectLoadError(f"{unreadable} Unexpected contents.")
    version = data.get("schema_version", 1)
    if not isinstance(version, int) or isinstance(version, bool):
        raise ProjectLoadError(f"{unreadable} Invalid schema version.")
    if version > CURRENT_SCHEMA_VERSION:
        raise ProjectLoadError(
            "This project was made by a newer version of Room Builder "
            f"(file version {version}, this app supports {CURRENT_SCHEMA_VERSION}). "
            "Update Room Builder to open it."
        )
    while version < CURRENT_SCHEMA_VERSION:
        migrate = MIGRATIONS.get(version)
        if migrate is None:
            raise ProjectLoadError(f"{unreadable} No migration from version {version}.")
        data = migrate(data)
        version += 1
        data["schema_version"] = version
    data["id"] = id  # the file name is authoritative
    try:
        return Project.model_validate(data)
    except ValidationError as e:
        raise ProjectLoadError(f"{unreadable} It has invalid contents: {e.error_count()} error(s).") from e


def list_projects(data_dir: Path) -> list[ProjectSummary]:
    items: list[ProjectSummary] = []
    for path in sorted((Path(data_dir) / "projects").glob("*.json")):
        if not _ID_RE.match(path.stem):
            items.append(
                ProjectSummary(
                    id=path.stem,
                    name=path.stem,
                    updated_at=None,
                    error="File name isn't a valid project id — rename it to a new 32-character id.",
                )
            )
            continue
        try:
            p = load_project(data_dir, path.stem)
            items.append(ProjectSummary(id=p.id, name=p.name, updated_at=p.updated_at))
        except ProjectLoadError as e:
            items.append(ProjectSummary(id=path.stem, name=path.stem, updated_at=None, error=e.message))
    items.sort(key=lambda s: s.updated_at.timestamp() if s.updated_at else 0, reverse=True)
    return items
