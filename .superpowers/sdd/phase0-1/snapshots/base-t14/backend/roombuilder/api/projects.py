import re
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel

from roombuilder.geometry.room import Point, Project, Room, Wall
from roombuilder.storage import projects as store

router = APIRouter()

_ID_RE = re.compile(r"^[0-9a-f]{32}$")


class CreateBody(BaseModel):
    name: str


class UpdateBody(BaseModel):
    name: str | None = None
    room: Room | None = None


def _data_dir(request: Request) -> Path:
    return request.app.state.data_dir


def _checked_id(id: str) -> str:
    if not _ID_RE.match(id):
        raise HTTPException(404, "Project not found")
    return id


def _load(request: Request, id: str) -> Project:
    _checked_id(id)
    try:
        return store.load_project(_data_dir(request), id)
    except FileNotFoundError:
        raise HTTPException(404, "Project not found")
    except store.ProjectLoadError as e:
        raise HTTPException(409, e.message)


@router.get("/projects")
def list_projects(request: Request) -> list[store.ProjectSummary]:
    return store.list_projects(_data_dir(request))


@router.post("/projects")
def create_project(body: CreateBody, request: Request) -> Project:
    now = datetime.now(timezone.utc)
    corners = [(0, 0), (4000, 0), (4000, 3000), (0, 3000)]
    room = Room(walls=[Wall(id=f"w{i + 1}", start=Point(x=x, y=y)) for i, (x, y) in enumerate(corners)])
    project = Project(id=uuid.uuid4().hex, name=body.name, room=room, created_at=now, updated_at=now)
    store.save_project(_data_dir(request), project)
    return project


@router.get("/projects/{id}")
def get_project(id: str, request: Request) -> Project:
    return _load(request, id)


@router.put("/projects/{id}")
def update_project(id: str, body: UpdateBody, request: Request) -> Project:
    project = _load(request, id)
    if body.name is not None:
        project.name = body.name
    if body.room is not None:
        project.room = body.room
    project.updated_at = datetime.now(timezone.utc)
    store.save_project(_data_dir(request), project)
    return project


@router.delete("/projects/{id}", status_code=204)
def delete_project(id: str, request: Request) -> Response:
    _checked_id(id)
    store.project_path(_data_dir(request), id).unlink(missing_ok=True)
    return Response(status_code=204)
