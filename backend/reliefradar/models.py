"""Shapes shared by the pipeline, the API and the dashboard."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

Language = Literal["en", "ml", "hi", "as", "bn", "gu", "kn", "mr", "or", "pa", "ta", "te", "ur", "xx"]
Need = Literal["rescue", "medical", "water", "food", "shelter", "supplies"]
Priority = Literal["critical", "high", "medium", "low"]
MessageStatus = Literal["processing", "kept", "filtered", "duplicate", "failed"]
IncidentStatus = Literal["pending_review", "assigned", "in_progress", "resolved", "dismissed"]
Precision = Literal["gps", "place", "district", "none"]
Source = Literal["test", "humaid", "report", "webhook"]
Dataset = Literal["test", "humaid", "live"]


class Span(BaseModel):
    """A stretch of the message that supports an extracted field."""

    start: int
    end: int
    kind: Literal["need", "people", "place", "danger", "vulnerable", "landmark"]


class Location(BaseModel):
    name: str | None = None
    district: str | None = None
    state: str | None = None
    lat: float | None = None
    lon: float | None = None
    precision: Precision = "none"
    radius_km: float | None = None
    set_by_operator: bool = False
    also: int = 0  # Other towns in India with the same name.
    unsure: str | None = None  # A name that fits several places, so no point is given.
    choices: int = 0


class Extraction(BaseModel):
    needs: list[Need] = Field(default_factory=list)
    people: int | None = None
    families: int | None = None
    area_report: bool = False
    vulnerable: list[str] = Field(default_factory=list)
    danger: list[str] = Field(default_factory=list)
    landmark: str | None = None
    landmark_kind: str | None = None
    location: Location = Field(default_factory=Location)
    has_contact: bool = False
    summary: str = ""
    method: Literal["rules", "gemini", "groq"] = "rules"
    spans: list[Span] = Field(default_factory=list)


class Decision(BaseModel):
    keep: bool
    reason: str
    label: str | None = None
    confidence: float | None = None
    method: Literal["rules", "model", "safety_rule", "gemini", "groq"] = "rules"


class Message(BaseModel):
    id: str
    seq: int
    source: Source
    text: str
    language: Language
    romanised: bool = False
    at: float
    status: MessageStatus = "processing"
    decision: Decision | None = None
    extraction: Extraction | None = None
    incident_id: str | None = None
    match_reasons: list[str] = Field(default_factory=list)
    note: str | None = None


class ScorePart(BaseModel):
    key: str
    label: str
    points: int
    max: int
    detail: str


class TeamOption(BaseModel):
    team_id: str
    distance_km: float | None
    reason: str


class Activity(BaseModel):
    at: float
    wall: float
    actor: str
    text: str


class Incident(BaseModel):
    id: str
    created_at: float
    updated_at: float
    status: IncidentStatus = "pending_review"
    priority: Priority = "low"
    score: int = 0
    breakdown: list[ScorePart] = Field(default_factory=list)
    needs: list[Need] = Field(default_factory=list)
    people: int | None = None
    families: int | None = None
    area_report: bool = False
    vulnerable: list[str] = Field(default_factory=list)
    danger: list[str] = Field(default_factory=list)
    hazards: list[str] = Field(default_factory=list)
    landmark: str | None = None
    landmark_kind: str | None = None
    location: Location = Field(default_factory=Location)
    summary: str = ""
    message_ids: list[str] = Field(default_factory=list)
    reports: int = 0
    says_safe: bool = False
    languages: list[Language] = Field(default_factory=list)
    options: list[TeamOption] = Field(default_factory=list)
    team_id: str | None = None
    replies: dict[str, str] = Field(default_factory=dict)
    replies_edited: list[str] = Field(default_factory=list)
    reply_approved: bool = False
    activity: list[Activity] = Field(default_factory=list)
    resolved_at: float | None = None


class Team(BaseModel):
    id: str
    name: str
    kind: str
    base: str
    district: str
    state: str
    lat: float
    lon: float
    capacity: int
    skills: list[Need]
    incident_ids: list[str] = Field(default_factory=list)


class Stats(BaseModel):
    total: int = 0
    kept: int = 0
    filtered: int = 0
    duplicates: int = 0
    incidents: int = 0
    active: int = 0
    critical: int = 0
    unlocated: int = 0
    people: int = 0
    people_unknown: int = 0
    resolved: int = 0


class Replay(BaseModel):
    dataset: Dataset
    playing: bool = False
    speed: int = 60
    clock: float = 0
    start: float = 0
    end: float = 0
    position: int = 0
    total: int = 0
