import os
from pathlib import Path

from fastapi import FastAPI
from starlette.middleware.trustedhost import TrustedHostMiddleware

from roombuilder.api import projects, providers, rooms, settings
from roombuilder.storage import db

VERSION = "0.1.0"


def create_app(data_dir: Path | None = None) -> FastAPI:
    if data_dir is None:
        data_dir = Path(os.environ.get("ROOMBUILDER_DATA_DIR") or "~/RoomBuilder").expanduser()
    data_dir = Path(data_dir)
    (data_dir / "projects").mkdir(parents=True, exist_ok=True)
    db.connect(data_dir).close()

    app = FastAPI(title="Room Builder", version=VERSION)
    app.state.data_dir = data_dir
    app.add_middleware(
        TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"]
    )

    @app.get("/api/health")
    def health() -> dict:
        return {"ok": True, "version": VERSION}

    app.include_router(settings.router, prefix="/api")
    app.include_router(providers.router, prefix="/api")
    app.include_router(projects.router, prefix="/api")
    app.include_router(rooms.router, prefix="/api")
    return app
