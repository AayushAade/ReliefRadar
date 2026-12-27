"""One workspace: a board of messages, incidents and teams, fed by a replay or by live reports."""

from __future__ import annotations

import asyncio
import contextlib
import json
import logging
import time
from collections.abc import Callable
from datetime import datetime

from . import replies, teams
from .ai import Reader, combine
from .classify import UNREAD, decide, distress, is_safe_update
from .config import BACKEND, settings
from .extract import extract, place_text, summarise
from .geo import gazetteer, read_coordinates
from .languages import NAMES
from .lexicon import hazards
from .merge import Evidence, best_match, score_match, similar
from .models import Activity, Dataset, Decision, Extraction, Incident, Location, Message, Replay, Source, Stats
from .score import priority, score
from .text import clean, detect_language, mask, phone_tokens

log = logging.getLogger("reliefradar.engine")
SPEEDS = {"test": (30, 60, 120, 300), "humaid": (600, 1800, 3600, 7200), "live": (1,)}
QUIET = {"test": 6 * 60, "humaid": 30 * 60, "live": 0}
SYSTEM = "ReliefRadar"
OPEN = ("pending_review", "assigned", "in_progress")
NEXT = {"assigned": {"in_progress", "resolved", "pending_review"}, "in_progress": {"resolved", "assigned"}, "resolved": {"pending_review"}, "dismissed": {"pending_review"}, "pending_review": {"dismissed", "resolved"}}


class Refused(Exception):
    """An action that does not make sense for the current state. The text is shown to the operator."""


def load_dataset(name: Dataset) -> list[dict]:
    """Rows of {at, text, source} in time order."""
    if name == "test":
        raw = json.loads((BACKEND / "data/test_messages.json").read_text(encoding="utf8"))
        start = datetime.fromisoformat(raw["start"]).timestamp()
        return [dict(at=start + r["minute"] * 60, text=r["text"], source="test") for r in raw["messages"]]
    if name == "humaid":
        path = settings().data_dir / "humaid_kerala_test.json"
        return json.loads(path.read_text(encoding="utf8"))["messages"] if path.exists() else []
    return []


class Workspace:
    def __init__(self, wid: str, reader: Reader | None, dataset: Dataset = "test"):
        self.id = wid
        self.code = ""
        self.reader = reader
        self.listeners: set[asyncio.Queue] = set()
        self.touched = time.time()
        self.rev = 0
        self.dirty = True
        self.lock = asyncio.Lock()
        self.task: asyncio.Task | None = None
        self.reset(dataset)

    def reset(self, dataset: Dataset) -> None:
        self.rows = load_dataset(dataset)
        start = self.rows[0]["at"] - 60 if self.rows else time.time()
        end = self.rows[-1]["at"] + 60 if self.rows else start
        self.replay = Replay(dataset=dataset, playing=dataset == "live", speed=SPEEDS[dataset][1 if len(SPEEDS[dataset]) > 1 else 0], clock=start, start=start, end=end, total=len(self.rows))
        self.messages: dict[str, Message] = {}
        self.incidents: dict[str, Incident] = {}
        self.evidence: dict[str, Evidence] = {}
        self.teams = teams.roster()
        self.focus: str | None = "Kerala" if dataset == "humaid" else None  # The state this board covers: a hint for shared names.
        self.next_incident = 1
        self.scored_at = start

    # -- events --------------------------------------------------------------

    def emit(self, kind: str, data: object) -> None:
        self.rev += 1
        self.dirty = True
        event = {"type": kind, "rev": self.rev, "data": data}
        for q in list(self.listeners):
            if q.full():  # A stalled client will reload the full state when it returns.
                self.listeners.discard(q)
            else:
                q.put_nowait(event)

    def send_incident(self, incident: Incident) -> None:
        self.emit("incident", incident.model_dump())

    def send_stats(self) -> None:
        self.emit("stats", self.stats().model_dump())

    def send_replay(self) -> None:
        self.emit("replay", self.replay.model_dump())

    def now(self) -> float:
        return time.time() if self.replay.dataset == "live" else self.replay.clock

    def stats(self) -> Stats:
        m, i = list(self.messages.values()), list(self.incidents.values())
        active = [x for x in i if x.status in OPEN]
        return Stats(
            total=len(m), kept=sum(x.status in ("kept", "duplicate") for x in m), filtered=sum(x.status == "filtered" for x in m), duplicates=sum(x.status == "duplicate" for x in m),
            incidents=len(i), active=len(active), critical=sum(x.priority == "critical" for x in active), unlocated=sum(x.location.precision == "none" for x in active),
            people=sum(x.people or 0 for x in active if not x.area_report), people_unknown=sum(x.people is None or x.area_report for x in active), resolved=sum(x.status == "resolved" for x in i),
        )

    def state(self) -> dict:
        return {
            "id": self.id, "code": self.code, "rev": self.rev, "focus": self.focus, "replay": self.replay.model_dump(), "speeds": SPEEDS[self.replay.dataset], "stats": self.stats().model_dump(),
            "messages": [m.model_dump() for m in self.messages.values()], "incidents": [i.model_dump() for i in self.incidents.values()], "teams": [t.model_dump() for t in self.teams.values()],
        }

    # -- reading a message ----------------------------------------------------

    async def add(self, raw: str, source: Source, at: float | None = None, coordinates: tuple[float, float] | None = None, phones: list[str] | None = None, live: bool = False, quiet: bool = False) -> Message:
        """Mask, understand, filter, merge and rank one message."""
        g = gazetteer()
        text = clean(raw)
        found, text = read_coordinates(text)
        coordinates = coordinates or found
        tokens = set(phones or []) | set(phone_tokens(text, settings().phone_secret))
        language, romanised = detect_language(text)
        text = mask(text, g.names)
        x = extract(text, coordinates, self.focus)
        decision = decide(text, language, romanised, x)
        answer = None
        if self.reader:
            # The replay only uses saved answers, so it never spends quota or waits on the network.
            answer = await self.reader.ask(text) if live else self.reader.cached(text)
        async with self.lock:
            at = self.now() if at is None else at
            if answer:
                x = combine(answer, x, self.reader.provider or "gemini", self.focus)
                decision = self._second_opinion(text, x, decision, answer)
            if decision.reason == UNREAD:
                where = place_text(x.location, x.landmark)
                x.summary = f"Message in {NAMES[language]} that needs a person to read it{f', sent about a place {where}' if where else ''}."
            seq = len(self.messages) + 1
            message = Message(id=f"m{seq}", seq=seq, source=source, text=text, language=language, romanised=romanised and language != "en", at=at, decision=decision, extraction=x)
            self.messages[message.id] = message
            if decision.keep:
                self._place(message, x, tokens)
            else:
                message.status = "filtered"
                if decision.reason == "Says people are safe":
                    self._note_safe(message, x)
            self.emit("message", message.model_dump())
            if not quiet:
                self.send_stats()
            return message

    def _second_opinion(self, text: str, x: Extraction, first: Decision, answer: dict) -> Decision:
        method = x.method
        if answer["asks_for_help"]:
            return first if first.keep and first.method == "safety_rule" else Decision(keep=True, reason="Asks for help", label=first.label, confidence=first.confidence, method=method)
        if first.keep and distress(text, x)[0] >= 5:
            return first.model_copy(update={"method": "safety_rule"})
        reason = answer["reason"] if answer["reason"] != "Asks for help" else "General appeal"
        return Decision(keep=False, reason=reason, label=first.label, confidence=first.confidence, method=method)

    def _place(self, message: Message, x: Extraction, phones: set[str]) -> None:
        key, why = best_match(x, message.text, phones, message.at, self.incidents, self.evidence)
        if key:
            incident, seen = self.incidents[key], self.evidence[key]
            repeat = similar(message.text, seen.texts) >= 96
            message.status = "duplicate" if repeat else "kept"
            message.match_reasons = why
            self._merge(incident, x, message, repeat)
            incident.activity.append(self._activity("Repeat of an earlier report" if repeat else "New report joined this incident"))
        else:
            key = f"RR-{1000 + self.next_incident}"
            self.next_incident += 1
            incident = Incident(id=key, created_at=message.at, updated_at=message.at, reports=1)
            self.incidents[key], self.evidence[key] = incident, Evidence()
            self._merge(incident, x, message, False, first=True)
            message.status = "kept"
            incident.activity.append(self._activity("Incident opened from the first report"))
        message.incident_id = key
        seen = self.evidence[key]
        seen.texts.append(message.text)
        seen.phones |= phones
        seen.needs |= set(x.needs)
        if x.people:
            seen.people.append(x.people)
        if x.landmark and x.landmark_kind:
            seen.landmarks.append((x.landmark_kind, x.landmark))
        self.refresh(incident)

    def _merge(self, incident: Incident, x: Extraction, message: Message, repeat: bool, first: bool = False) -> None:
        rank = {"gps": 3, "place": 2, "district": 1, "none": 0}
        incident.message_ids.append(message.id)
        incident.updated_at = max(incident.updated_at, message.at)
        if not first and not repeat:
            incident.reports += 1
        if message.language not in incident.languages:
            incident.languages.append(message.language)
        for name in ("needs", "danger", "vulnerable"):
            current = getattr(incident, name)
            current += [v for v in getattr(x, name) if v not in current]
        # Repeated reports describe the same people, so take the largest count instead of adding them up.
        if x.people:
            incident.people = max(incident.people or 0, x.people)
        incident.families = max(filter(None, (incident.families, x.families)), default=None)
        incident.area_report = incident.area_report or x.area_report
        if x.landmark and (not incident.landmark or (x.landmark[:1].isupper() and not incident.landmark[:1].isupper())):
            incident.landmark, incident.landmark_kind = x.landmark, x.landmark_kind
        here, hint = incident.location, bool(x.location.unsure or x.location.state)
        if (rank[x.location.precision] > rank[here.precision] or (rank[here.precision] == 0 and hint and not here.unsure)) and not here.set_by_operator:
            incident.location = x.location.model_copy()
        incident.summary = x.summary if first else summarise(self._as_extraction(incident))

    def _as_extraction(self, i: Incident) -> Extraction:
        return Extraction(needs=i.needs, people=i.people, families=i.families, area_report=i.area_report, vulnerable=i.vulnerable, danger=i.danger, landmark=i.landmark, landmark_kind=i.landmark_kind, location=i.location)

    def _note_safe(self, message: Message, x: Extraction) -> None:
        """A "they are safe now" message never closes an incident. It asks a person to check."""
        x = x.model_copy(update={"needs": ["rescue"], "area_report": False})
        ranked = sorted(((score_match(x, message.text, set(), message.at, i, self.evidence[k])[0], k) for k, i in self.incidents.items()), reverse=True)
        if ranked and ranked[0][0] >= 5:
            incident = self.incidents[ranked[0][1]]
            incident.says_safe = True
            message.incident_id = incident.id
            message.note = "Linked to this incident. A person needs to confirm before it is closed."
            incident.activity.append(self._activity("A message says these people are safe. Confirm, then resolve."))
            self.send_incident(incident)

    def refresh(self, incident: Incident, send: bool = True) -> None:
        incident.score, incident.breakdown = score(incident, max(self.now(), incident.updated_at))
        incident.priority = priority(incident.score)
        incident.hazards = hazards("\n".join(self.evidence[incident.id].texts))
        if incident.status == "pending_review":
            incident.options = teams.suggest(incident, self.teams)
            fresh = replies.draft(incident)
            incident.replies = {**fresh, **{k: v for k, v in incident.replies.items() if k in incident.replies_edited}}
        if send:
            self.send_incident(incident)

    def _activity(self, text: str, actor: str = SYSTEM) -> Activity:
        return Activity(at=self.now(), wall=time.time(), actor=actor, text=text)

    # -- what the coordinator does ---------------------------------------------

    def _get(self, iid: str) -> Incident:
        if iid not in self.incidents:
            raise Refused("That incident no longer exists. Refresh the page.")
        return self.incidents[iid]

    def _release(self, incident: Incident) -> None:
        if incident.team_id:
            team = self.teams[incident.team_id]
            team.incident_ids = [i for i in team.incident_ids if i != incident.id]
            self.emit("team", team.model_dump())

    async def assign(self, iid: str, team_id: str, actor: str) -> Incident:
        async with self.lock:
            incident = self._get(iid)
            if incident.status != "pending_review":
                raise Refused("This incident has already been assigned.")
            if team_id not in self.teams:
                raise Refused("Choose a response unit first.")
            team = self.teams[team_id]
            incident.team_id, incident.status, incident.reply_approved = team_id, "assigned", True
            team.incident_ids.append(iid)
            incident.activity.append(self._activity(f"Approved. {team.name} assigned and the reply marked ready to send", actor))
            self.emit("team", team.model_dump())
            self.send_incident(incident)
            self._reconsider()
            return incident

    async def set_status(self, iid: str, status: str, actor: str) -> Incident:
        async with self.lock:
            incident = self._get(iid)
            if status not in NEXT[incident.status]:
                raise Refused(f"An incident that is {incident.status.replace('_', ' ')} cannot move to {status.replace('_', ' ')}.")
            words = {"in_progress": "Marked in progress", "resolved": "Marked resolved", "dismissed": "Dismissed as not a real incident", "pending_review": "Reopened for review", "assigned": "Moved back to assigned"}
            if status in ("resolved", "dismissed", "pending_review"):
                self._release(incident)
            if status == "pending_review":
                incident.team_id, incident.reply_approved = None, False
            incident.status = status  # type: ignore[assignment]
            incident.resolved_at = self.now() if status == "resolved" else None
            if status == "resolved":
                incident.says_safe = False
            incident.activity.append(self._activity(words[status], actor))
            self.refresh(incident)
            self.send_stats()
            self._reconsider()
            return incident

    def _reconsider(self) -> None:
        """Team load changed, so suggestions for waiting incidents may change too."""
        for other in self.incidents.values():
            if other.status == "pending_review":
                fresh = teams.suggest(other, self.teams)
                if fresh != other.options:
                    other.options = fresh
                    self.send_incident(other)

    async def edit_reply(self, iid: str, language: str, text: str, actor: str) -> Incident:
        async with self.lock:
            incident = self._get(iid)
            if incident.reply_approved:
                raise Refused("This reply is already approved. Reopen the incident to change it.")
            if language not in incident.replies:
                raise Refused("There is no draft in that language for this incident.")
            text = text.strip()
            if text:
                incident.replies[language] = text
                if language not in incident.replies_edited:
                    incident.replies_edited.append(language)
            else:
                incident.replies_edited = [x for x in incident.replies_edited if x != language]
                incident.replies[language] = replies.draft(incident)[language]
            incident.activity.append(self._activity(f"Edited the {NAMES[language]} reply" if text else "Restored the drafted reply", actor))
            self.send_incident(incident)
            return incident

    async def set_focus(self, state: str | None) -> None:
        async with self.lock:
            self.focus = state
            self.emit("focus", state)

    async def set_location(self, iid: str, name: str, district: str, state: str, lat: float, lon: float, actor: str) -> Incident:
        async with self.lock:
            incident = self._get(iid)
            incident.location = Location(name=name, district=district or None, state=state, lat=lat, lon=lon, precision="place", radius_km=1.5, set_by_operator=True)
            incident.summary = summarise(self._as_extraction(incident))
            incident.activity.append(self._activity("Set the location to " + ", ".join(dict.fromkeys(p for p in (name, district, state) if p)), actor))
            self.refresh(incident)
            self.send_stats()
            return incident

    async def split(self, iid: str, mid: str, actor: str) -> Incident:
        """Take a wrongly merged message out and give it its own incident."""
        async with self.lock:
            incident = self._get(iid)
            if mid not in incident.message_ids or len(incident.message_ids) < 2:
                raise Refused("This is the only report in the incident, so it cannot be split.")
            message = self.messages[mid]
            keep = [self.messages[i] for i in incident.message_ids if i != mid]
            self._rebuild(incident, keep)
            incident.activity.append(self._activity("Split one report into its own incident", actor))
            self.refresh(incident)
            key = f"RR-{1000 + self.next_incident}"
            self.next_incident += 1
            fresh = Incident(id=key, created_at=message.at, updated_at=message.at, reports=1)
            self.incidents[key] = fresh
            self._rebuild(fresh, [message])
            fresh.activity.append(self._activity(f"Split from {iid}", actor))
            self.refresh(fresh)
            for m in [message, *keep]:
                self.emit("message", m.model_dump())
            self.send_stats()
            return fresh

    def _rebuild(self, incident: Incident, messages: list[Message]) -> None:
        pinned = incident.location if incident.location.set_by_operator else None
        seen = self.evidence[incident.id] = Evidence()
        for name in ("needs", "danger", "vulnerable", "message_ids", "languages"):
            setattr(incident, name, [])
        incident.people = incident.families = incident.landmark = incident.landmark_kind = None
        incident.area_report, incident.reports, incident.location = False, 1, pinned or Location()
        for n, m in enumerate(messages):
            x = m.extraction or Extraction()
            m.incident_id, m.match_reasons = incident.id, [] if n == 0 else m.match_reasons
            m.status = "kept" if n == 0 else m.status
            self._merge(incident, x, m, m.status == "duplicate", first=n == 0)
            seen.texts.append(m.text)
            seen.needs |= set(x.needs)
            seen.people += [x.people] if x.people else []
            seen.landmarks += [(x.landmark_kind, x.landmark)] if x.landmark and x.landmark_kind else []

    # -- replay ----------------------------------------------------------------

    async def control(self, action: str, speed: int | None = None, dataset: Dataset | None = None) -> None:
        r = self.replay
        if action == "load" and dataset:
            await self.stop()
            async with self.lock:
                self.reset(dataset)
                self.replay.playing = True
            self.emit("reload", None)
        elif action == "restart":
            await self.stop()
            async with self.lock:
                self.reset(r.dataset)
                self.replay.playing = True
            self.emit("reload", None)
        elif action == "play" and r.position < r.total:
            r.playing = True
        elif action == "pause" and r.dataset != "live":
            r.playing = False
        elif action == "finish":
            await self.stop()
            while self.replay.position < self.replay.total:
                await self._step(quiet=True)
                if self.replay.position % 25 == 0:
                    await asyncio.sleep(0)
            self.replay.clock, self.replay.playing = self.replay.end, False
            self.emit("reload", None)
        if speed in SPEEDS[self.replay.dataset]:
            self.replay.speed = speed
        self.send_replay()
        self.ensure_running()

    async def stop(self) -> None:
        if self.task and not self.task.done():
            self.task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self.task
        self.task = None

    def ensure_running(self) -> None:
        if self.replay.playing and self.replay.dataset != "live" and (self.task is None or self.task.done()):
            self.task = asyncio.create_task(self._run())

    async def _step(self, quiet: bool = False) -> None:
        row = self.rows[self.replay.position]
        self.replay.position += 1
        self.replay.clock = max(self.replay.clock, row["at"])
        await self.add(row["text"], row["source"], at=row["at"], coordinates=tuple(row["coordinates"]) if row.get("coordinates") else None, phones=row.get("phones"), quiet=quiet)

    async def _run(self) -> None:
        last, told = time.monotonic(), 0.0
        while self.replay.playing:
            await asyncio.sleep(0.1)
            tick, r = time.monotonic(), self.replay
            if not self.listeners and time.time() - self.touched > 30:
                r.playing = False  # Nobody is watching. It picks up again when someone returns.
                break
            r.clock += (tick - last) * r.speed
            last = tick
            if r.position < r.total:
                gap = self.rows[r.position]["at"] - r.clock
                if gap > QUIET[r.dataset]:
                    r.clock = self.rows[r.position]["at"] - QUIET[r.dataset]
            done = 0
            while r.position < r.total and self.rows[r.position]["at"] <= r.clock and done < 4:
                await self._step()
                done += 1
            if r.position >= r.total and r.clock >= r.end:
                r.clock, r.playing = r.end, False
            self._age()
            if tick - told > 0.5 or done or not r.playing:
                told = tick
                self.send_replay()

    def _age(self) -> None:
        """Waiting makes an incident more urgent, so rescore as time passes."""
        if self.now() - self.scored_at < 600:
            return
        self.scored_at = self.now()
        for incident in self.incidents.values():
            if incident.status in OPEN:
                before = incident.score
                self.refresh(incident, send=False)
                if incident.score != before:
                    self.send_incident(incident)

    # -- saving ------------------------------------------------------------------

    def dump(self) -> str:
        return json.dumps({
            **self.state(), "next_incident": self.next_incident,
            "evidence": {k: dict(texts=e.texts, phones=sorted(e.phones), people=e.people, landmarks=e.landmarks, needs=sorted(e.needs)) for k, e in self.evidence.items()},
        }, ensure_ascii=False)

    @classmethod
    def load(cls, raw: str, reader: Reader | None) -> Workspace:
        d = json.loads(raw)
        ws = cls(d["id"], reader, d["replay"]["dataset"])
        ws.replay = Replay(**d["replay"])
        ws.replay.playing = ws.replay.dataset == "live"
        ws.rev = d["rev"]
        ws.focus = d.get("focus")
        ws.messages = {m["id"]: Message(**m) for m in d["messages"]}
        ws.incidents = {i["id"]: Incident(**i) for i in d["incidents"]}
        for t in d["teams"]:
            if t["id"] in ws.teams:
                ws.teams[t["id"]].incident_ids = t["incident_ids"]
        ws.evidence = {k: Evidence(texts=e["texts"], phones=set(e["phones"]), people=e["people"], landmarks=[tuple(x) for x in e["landmarks"]], needs=set(e["needs"])) for k, e in d["evidence"].items()}
        ws.next_incident = d["next_incident"]
        return ws


Listener = Callable[[dict], None]
__all__ = ["Refused", "Workspace", "is_safe_update", "place_text"]
