"""HTTP API, live event stream, and (in production) the built dashboard."""

from __future__ import annotations

import asyncio
import contextlib
import hmac
import json
import time
from collections import defaultdict, deque
from collections.abc import AsyncIterator
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from pydantic import BaseModel, Field
from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from .classify import model
from .config import BACKEND, settings
from .engine import Refused, Workspace, load_dataset
from .geo import BOUNDS, gazetteer
from .models import Dataset, Language
from .store import Store


@contextlib.asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    gazetteer(), model()  # Load once, before the first visitor.
    app.state.store = Store()
    saver = asyncio.create_task(app.state.store.run())
    yield
    saver.cancel()
    await app.state.store.save()


app = FastAPI(title="ReliefRadar", version="1.0.0", lifespan=lifespan, docs_url="/api/docs", openapi_url="/api/openapi.json", redoc_url=None)
app.add_middleware(GZipMiddleware, minimum_size=1200)
app.add_middleware(CORSMiddleware, allow_origins=[o.strip() for o in settings().allowed_origins.split(",") if o.strip()], allow_methods=["GET", "POST"], allow_headers=["content-type"])

CSP = (
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; "
    "img-src 'self' data: blob: https://*.basemaps.cartocdn.com https://tiles.maps.eox.at https://s3.amazonaws.com; "
    "connect-src 'self' https://*.basemaps.cartocdn.com https://basemaps.cartocdn.com https://tiles.maps.eox.at https://s3.amazonaws.com; "
    "frame-ancestors 'self'; base-uri 'self'; form-action 'self'"
)


class SecurityHeaders:
    """Works on the raw connection, so a browser that leaves a live stream early is not an error."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        path = scope["path"]

        async def labelled(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers["X-Content-Type-Options"] = "nosniff"
                headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
                if not path.startswith("/api/docs"):
                    headers["Content-Security-Policy"] = CSP
                if path.startswith("/assets/") and message["status"] == 200:
                    headers["Cache-Control"] = "public, max-age=31536000, immutable"
            await send(message)

        await self.app(scope, receive, labelled)


app.add_middleware(SecurityHeaders)


@app.exception_handler(Refused)
async def refused(_: Request, err: Refused) -> JSONResponse:
    return JSONResponse({"detail": str(err)}, status_code=409)


# -- limits ---------------------------------------------------------------------

_hits: dict[str, deque[float]] = defaultdict(deque)


def sender(request: Request) -> str:
    """The caller's address. The first address in X-Forwarded-For is only what the caller claims, so where the number of
    proxies is known, the one written by the outermost trusted proxy is used instead."""
    chain = [x.strip() for x in request.headers.get("x-forwarded-for", "").split(",") if x.strip()]
    hops = settings().trusted_proxies
    if chain and hops is None:
        return chain[0]
    if chain and hops:
        return chain[-min(hops, len(chain))]
    return request.client.host if request.client else ""


def limit(name: str, count: int, seconds: int, board: int = 0, server: int = 0):
    """At most `count` calls from one sender. `board` and `server` are limits for everyone together, which a sender
    cannot get around by claiming to be someone else. Refused calls do not count towards them."""

    def check(request: Request) -> None:
        now = time.time()
        place = request.path_params.get("code") or request.path_params.get("wid")
        caps = [(f"{name}:from:{sender(request)}", count), (f"{name}:board:{place}", board), (f"{name}:server", server)]
        logs = [(_hits[key], cap) for key, cap in caps if cap]
        for log, cap in logs:
            while log and now - log[0] > seconds:
                log.popleft()
            if len(log) >= cap:
                raise HTTPException(429, "Too many requests. Wait a minute and try again.")
        for log, _ in logs:
            log.append(now)
        if len(_hits) > 5000:
            for key in [k for k, v in _hits.items() if not v or now - v[-1] > 3600]:
                del _hits[key]

    return Depends(check)


def workspace(wid: str, request: Request) -> Workspace:
    ws = request.app.state.store.get(wid)
    if not ws:
        raise HTTPException(404, "This workspace has expired. Start a new one.")
    return ws


def shared(code: str, request: Request) -> Workspace:
    ws = request.app.state.store.by_code(code)
    if not ws:
        raise HTTPException(404, "This report link has expired. Ask the coordinator for a new one.")
    return ws


Board = Annotated[Workspace, Depends(workspace)]
Inbox = Annotated[Workspace, Depends(shared)]
Name = Annotated[str, Field(min_length=1, max_length=60)]

# -- requests --------------------------------------------------------------------


class Start(BaseModel):
    dataset: Dataset = "test"


class Control(BaseModel):
    action: Literal["play", "pause", "restart", "finish", "load", "speed"]
    speed: int | None = None
    dataset: Dataset | None = None


class Report(BaseModel):
    text: str = Field(min_length=3, max_length=1200)
    lat: float | None = None
    lon: float | None = None


class Assign(BaseModel):
    team_id: str
    operator: Name


class Status(BaseModel):
    status: Literal["pending_review", "assigned", "in_progress", "resolved", "dismissed"]
    operator: Name


class Reply(BaseModel):
    language: Language
    text: str = Field(max_length=900)
    operator: Name


class Place(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    district: str = Field(max_length=60)
    state: str = Field(max_length=60)
    lat: float = Field(ge=BOUNDS[0], le=BOUNDS[2])
    lon: float = Field(ge=BOUNDS[1], le=BOUNDS[3])
    operator: Name


class Focus(BaseModel):
    state: str | None = Field(default=None, max_length=60)


class Split(BaseModel):
    message_id: str
    operator: Name


# -- routes ----------------------------------------------------------------------


@app.get("/api/health")
async def health() -> dict:
    return {"ok": True}


@app.get("/api/meta")
async def meta(request: Request) -> dict:
    reader = request.app.state.store.reader
    path = BACKEND / "data/evaluation.json"
    return {
        "ai": {"provider": reader.provider, "model": settings().gemini_model if reader.provider == "gemini" else settings().groq_model if reader.provider else None, "error": reader.last_error},
        "datasets": {"test": True, "humaid": bool(load_dataset("humaid")), "live": True},
        "filter_model": model() is not None,
        "evaluation": json.loads(path.read_text()) if path.exists() else None,
        "places": gazetteer().count,
        "states": sorted(gazetteer().states),
        "webhook": bool(settings().webhook_token),
    }


@app.get("/api/places")
def places(q: str, near: str | None = None) -> list[dict]:
    return [{"name": p.name, "district": p.district, "state": p.state, "lat": p.lat, "lon": p.lon} for p in gazetteer().search(q[:60], focus=near)]


@app.post("/api/workspaces", dependencies=[limit("create", 40, 3600, server=600)])
async def create(body: Start, request: Request) -> dict:
    ws = await request.app.state.store.create(body.dataset)
    return ws.state()


@app.get("/api/workspaces/{wid}")
async def state(ws: Board) -> dict:
    return ws.state()


@app.get("/api/workspaces/{wid}/events")
async def events(ws: Board, request: Request) -> StreamingResponse:
    queue: asyncio.Queue = asyncio.Queue(maxsize=600)

    async def stream() -> AsyncIterator[str]:
        ws.listeners.add(queue)
        ws.ensure_running()
        try:
            yield f"data: {json.dumps({'type': 'hello', 'rev': ws.rev, 'data': None})}\n\n"
            while queue in ws.listeners:
                try:
                    event = await asyncio.wait_for(queue.get(), 12)
                    yield f"data: {json.dumps(event, ensure_ascii=False)}\n\n"
                except TimeoutError:
                    ws.touched = time.time()
                    yield f"data: {json.dumps({'type': 'ping', 'rev': ws.rev, 'data': None})}\n\n"
        finally:
            ws.listeners.discard(queue)
            ws.touched = time.time()

    return StreamingResponse(stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"})


@app.post("/api/workspaces/{wid}/replay", dependencies=[limit("replay", 120, 60)])
async def replay(body: Control, ws: Board) -> dict:
    await ws.control(body.action, body.speed, body.dataset)
    return ws.replay.model_dump()


async def _receive(ws: Workspace, body: Report, source: Literal["report", "webhook"]) -> dict:
    here = (body.lat, body.lon) if body.lat is not None and body.lon is not None and gazetteer().in_india(body.lat, body.lon) else None
    message = await ws.add(body.text, source, coordinates=here, live=True)
    incident = ws.incidents.get(message.incident_id or "")
    return {"message": message.model_dump(), "incident": incident.model_dump() if incident else None}


@app.post("/api/workspaces/{wid}/messages", dependencies=[limit("message", 20, 60, board=120)])
async def add_message(body: Report, ws: Board) -> dict:
    return await _receive(ws, body, "report")


@app.get("/api/report/{code}")
async def report_info(ws: Inbox) -> dict:
    return {"open": True, "dataset": ws.replay.dataset}


@app.post("/api/report/{code}", dependencies=[limit("report", 8, 60, board=120)])
async def report(body: Report, ws: Inbox) -> dict:
    """The public form. Says only what the sender needs to know, never what is on the board."""
    m = (await _receive(ws, body, "report"))["message"]
    x = m["extraction"]
    return {"received": True, "understood": m["decision"]["keep"], "language": m["language"], "needs": x["needs"], "people": x["people"], "place": x["location"]["name"], "state": x["location"]["state"], "unsure": x["location"]["unsure"], "precision": x["location"]["precision"]}


@app.post("/api/hooks/{code}", dependencies=[limit("hook", 120, 60, board=240)])
async def hook(body: Report, ws: Inbox, x_webhook_token: Annotated[str, Header()] = "") -> dict:
    """For message sources such as an SMS gateway or a chat bot. Needs WEBHOOK_TOKEN to be set."""
    secret = settings().webhook_token
    if not secret or not hmac.compare_digest(secret.encode(), x_webhook_token.encode()):
        raise HTTPException(401, "Wrong or missing webhook token.")
    m = (await _receive(ws, body, "webhook"))["message"]
    return {"id": m["id"], "kept": m["decision"]["keep"], "incident_id": m["incident_id"]}


@app.post("/api/workspaces/{wid}/incidents/{iid}/assign")
async def assign(iid: str, body: Assign, ws: Board) -> dict:
    return (await ws.assign(iid, body.team_id, body.operator)).model_dump()


@app.post("/api/workspaces/{wid}/incidents/{iid}/status")
async def set_status(iid: str, body: Status, ws: Board) -> dict:
    return (await ws.set_status(iid, body.status, body.operator)).model_dump()


@app.post("/api/workspaces/{wid}/incidents/{iid}/reply")
async def edit_reply(iid: str, body: Reply, ws: Board) -> dict:
    return (await ws.edit_reply(iid, body.language, body.text, body.operator)).model_dump()


@app.post("/api/workspaces/{wid}/incidents/{iid}/location")
async def set_location(iid: str, body: Place, ws: Board) -> dict:
    return (await ws.set_location(iid, body.name, body.district, body.state, body.lat, body.lon, body.operator)).model_dump()


@app.post("/api/workspaces/{wid}/focus")
async def set_focus(body: Focus, ws: Board) -> dict:
    """The state this board covers. A name found in several states is read as the one in this state."""
    if body.state and body.state not in gazetteer().states:
        raise HTTPException(422, "Choose a state or union territory from the list.")
    await ws.set_focus(body.state)
    return {"focus": ws.focus}


@app.post("/api/workspaces/{wid}/incidents/{iid}/split")
async def split(iid: str, body: Split, ws: Board) -> dict:
    return (await ws.split(iid, body.message_id, body.operator)).model_dump()


# -- built dashboard ----------------------------------------------------------------


@app.get("/{path:path}", include_in_schema=False)
async def page(path: str) -> FileResponse:
    if path.startswith("api/"):
        raise HTTPException(404, "Not found")
    root = settings().frontend_dir.resolve()
    file = (root / path).resolve()
    if path and file.is_relative_to(root) and file.is_file():
        return FileResponse(file)
    if path.startswith("assets/"):  # A file from an older build. Answering with the page would break it for good.
        raise HTTPException(404, "Not found")
    if not (root / "index.html").exists():
        raise HTTPException(404, "The dashboard has not been built. Run npm run build in frontend/.")
    return FileResponse(root / "index.html", headers={"Cache-Control": "no-cache"})
