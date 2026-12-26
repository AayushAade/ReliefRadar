/** The shapes the API sends. Kept in step with backend/reliefradar/models.py. */

export type Language = "en" | "ml" | "hi";
export type Need = "rescue" | "medical" | "water" | "food" | "shelter" | "supplies";
export type Priority = "critical" | "high" | "medium" | "low";
export type MessageStatus = "processing" | "kept" | "filtered" | "duplicate" | "failed";
export type IncidentStatus = "pending_review" | "assigned" | "in_progress" | "resolved" | "dismissed";
export type Dataset = "test" | "humaid" | "live";
export type Reader = "rules" | "model" | "safety_rule" | "gemini" | "groq";

export interface Span {
  start: number;
  end: number;
  kind: "need" | "people" | "place" | "danger" | "vulnerable" | "landmark";
}
export interface Location {
  name: string | null;
  district: string | null;
  lat: number | null;
  lon: number | null;
  precision: "gps" | "place" | "district" | "none";
  radius_km: number | null;
  set_by_operator: boolean;
}
export interface Extraction {
  needs: Need[];
  people: number | null;
  families: number | null;
  area_report: boolean;
  vulnerable: string[];
  danger: string[];
  landmark: string | null;
  landmark_kind: string | null;
  location: Location;
  has_contact: boolean;
  summary: string;
  method: "rules" | "gemini" | "groq";
  spans: Span[];
}
export interface Decision {
  keep: boolean;
  reason: string;
  label: string | null;
  confidence: number | null;
  method: Reader;
}
export interface Message {
  id: string;
  seq: number;
  source: "test" | "humaid" | "report" | "webhook";
  text: string;
  language: Language;
  romanised: boolean;
  at: number;
  status: MessageStatus;
  decision: Decision | null;
  extraction: Extraction | null;
  incident_id: string | null;
  match_reasons: string[];
  note: string | null;
}
export interface ScorePart {
  key: string;
  label: string;
  points: number;
  max: number;
  detail: string;
}
export interface TeamOption {
  team_id: string;
  distance_km: number | null;
  reason: string;
}
export interface Activity {
  at: number;
  wall: number;
  actor: string;
  text: string;
}
export interface Incident {
  id: string;
  created_at: number;
  updated_at: number;
  status: IncidentStatus;
  priority: Priority;
  score: number;
  breakdown: ScorePart[];
  needs: Need[];
  people: number | null;
  families: number | null;
  area_report: boolean;
  vulnerable: string[];
  danger: string[];
  landmark: string | null;
  landmark_kind: string | null;
  location: Location;
  summary: string;
  message_ids: string[];
  reports: number;
  says_safe: boolean;
  languages: Language[];
  options: TeamOption[];
  team_id: string | null;
  replies: Record<Language, string>;
  replies_edited: Language[];
  reply_approved: boolean;
  activity: Activity[];
  resolved_at: number | null;
}
export interface Team {
  id: string;
  name: string;
  kind: string;
  base: string;
  district: string;
  lat: number;
  lon: number;
  capacity: number;
  skills: Need[];
  incident_ids: string[];
}
export interface Stats {
  total: number;
  kept: number;
  filtered: number;
  duplicates: number;
  incidents: number;
  active: number;
  critical: number;
  unlocated: number;
  people: number;
  people_unknown: number;
  resolved: number;
}
export interface Replay {
  dataset: Dataset;
  playing: boolean;
  speed: number;
  clock: number;
  start: number;
  end: number;
  position: number;
  total: number;
}
export interface BoardState {
  id: string;
  code: string;
  rev: number;
  replay: Replay;
  speeds: number[];
  stats: Stats;
  messages: Message[];
  incidents: Incident[];
  teams: Team[];
}
export interface ClassScore {
  label: string;
  precision: number;
  recall: number;
  f1: number;
  count: number;
}
export interface Evaluation {
  trained: string;
  data: string;
  train_size: number;
  test_size: number;
  weighted_f1: number;
  macro_f1: number;
  accuracy: number;
  baseline_weighted_f1: number;
  baseline_accuracy: number;
  classes: ClassScore[];
  confusion: number[][];
}
export interface Meta {
  ai: { provider: "gemini" | "groq" | null; model: string | null; error: string | null };
  datasets: Record<Dataset, boolean>;
  filter_model: boolean;
  evaluation: Evaluation | null;
  places: number;
  webhook: boolean;
}
export interface Place {
  name: string;
  district: string;
  lat: number;
  lon: number;
}
export interface Receipt {
  received: boolean;
  understood: boolean;
  language: Language;
  needs: Need[];
  people: number | null;
  place: string | null;
  precision: Location["precision"];
}
export type BoardEvent =
  | { type: "hello" | "ping" | "reload"; rev: number; data: null }
  | { type: "message"; rev: number; data: Message }
  | { type: "incident"; rev: number; data: Incident }
  | { type: "team"; rev: number; data: Team }
  | { type: "stats"; rev: number; data: Stats }
  | { type: "replay"; rev: number; data: Replay };
