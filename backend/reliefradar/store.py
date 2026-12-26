"""Workspaces: created on demand, saved to SQLite, reloaded after a restart."""

from __future__ import annotations

import asyncio
import logging
import secrets
import sqlite3
import time

from .ai import Reader
from .config import settings
from .engine import Workspace
from .models import Dataset

log = logging.getLogger("reliefradar.store")


class Store:
    def __init__(self) -> None:
        cfg = settings()
        cfg.data_dir.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(cfg.data_dir / "workspaces.sqlite", check_same_thread=False)
        self.db.execute("create table if not exists workspaces (id text primary key, code text unique not null, body text not null, saved real not null)")
        self.db.commit()
        self.reader = Reader()
        self.open: dict[str, Workspace] = {}
        self.codes: dict[str, str] = {}

    async def create(self, dataset: Dataset) -> Workspace:
        if len(self.open) >= settings().max_workspaces:
            await self.close_idle(force=True)
        # The report code can only add messages. The workspace id controls the board, so it is never shared.
        ws = Workspace(secrets.token_urlsafe(12), self.reader, dataset)
        code = secrets.token_hex(4)
        ws.code = code
        self.open[ws.id], self.codes[code] = ws, ws.id
        ws.replay.playing = True
        return ws

    def get(self, wid: str) -> Workspace | None:
        ws = self.open.get(wid)
        if not ws and (row := self.db.execute("select body, code from workspaces where id = ?", (wid,)).fetchone()):
            ws = Workspace.load(row[0], self.reader)
            ws.code = row[1]
            self.open[wid], self.codes[row[1]] = ws, wid
        if ws:
            ws.touched = time.time()
        return ws

    def by_code(self, code: str) -> Workspace | None:
        wid = self.codes.get(code)
        if not wid and (row := self.db.execute("select id from workspaces where code = ?", (code,)).fetchone()):
            wid = row[0]
        return self.get(wid) if wid else None

    def _write(self, rows: list[tuple[str, str, str, float]]) -> None:
        with self.db:
            self.db.executemany("insert or replace into workspaces values (?, ?, ?, ?)", rows)

    async def save(self) -> None:
        rows = []
        for ws in list(self.open.values()):
            if ws.dirty:
                ws.dirty = False
                rows.append((ws.id, ws.code, ws.dump(), time.time()))
        if rows:
            await asyncio.to_thread(self._write, rows)

    async def close_idle(self, force: bool = False) -> None:
        await self.save()
        limit = settings().workspace_hours * 3600
        idle = sorted((w for w in self.open.values() if not w.listeners), key=lambda w: w.touched)
        for n, ws in enumerate(idle):
            if time.time() - ws.touched > 1800 or (force and n < 10):
                await ws.stop()
                self.open.pop(ws.id, None)
        with self.db:
            self.db.execute("delete from workspaces where saved < ?", (time.time() - limit,))

    async def run(self) -> None:
        turn = 0
        while True:
            await asyncio.sleep(5)
            turn += 1
            try:
                await (self.close_idle() if turn % 60 == 0 else self.save())
            except Exception:
                log.exception("Saving workspaces failed")
