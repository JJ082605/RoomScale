import sqlite3
from collections.abc import Iterator
from typing import Literal

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from roombuilder.storage import db

router = APIRouter()


def get_conn(request: Request) -> Iterator[sqlite3.Connection]:
    conn = db.connect(request.app.state.data_dir)
    try:
        yield conn
    finally:
        conn.close()


class Settings(BaseModel):
    units: Literal["cm", "in"]


@router.get("/settings")
def read_settings(conn: sqlite3.Connection = Depends(get_conn)) -> Settings:
    return Settings(units=db.get_setting(conn, "units", "cm"))


@router.put("/settings")
def update_settings(body: Settings, conn: sqlite3.Connection = Depends(get_conn)) -> Settings:
    db.set_setting(conn, "units", body.units)
    return body
