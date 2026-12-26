import type { BoardState, Dataset, Incident, IncidentStatus, Language, Message, Meta, Place, Receipt, Replay } from "./types";

const BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

/** An answer from the server that was not a success. `status` 0 means it could not be reached. */
export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function call<T>(path: string, body?: unknown, timeout = 20_000): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
    });
  } catch {
    throw new ApiError(0, "ReliefRadar's server did not answer. Check your connection and try again.");
  }
  if (res.ok) return res.json() as Promise<T>;
  const detail = await res
    .json()
    .then((d) => (typeof d.detail === "string" ? d.detail : null))
    .catch(() => null);
  if (res.status === 429) throw new ApiError(429, detail ?? "Too many requests. Wait a moment and try again.");
  throw new ApiError(res.status, detail ?? "The server could not do that. Try again.");
}

const board = (id: string) => `/workspaces/${encodeURIComponent(id)}`;
const one = (id: string, incident: string) => `${board(id)}/incidents/${encodeURIComponent(incident)}`;

export type ReplayAction = "play" | "pause" | "restart" | "finish" | "load" | "speed";

export const api = {
  meta: () => call<Meta>("/meta"),
  places: (q: string, near?: string | null) => call<Place[]>(`/places?q=${encodeURIComponent(q)}${near ? `&near=${encodeURIComponent(near)}` : ""}`),
  create: (dataset: Dataset) => call<BoardState>("/workspaces", { dataset }, 70_000),
  state: (id: string) => call<BoardState>(board(id)),
  replay: (id: string, action: ReplayAction, extra: { speed?: number; dataset?: Dataset } = {}) => call<Replay>(`${board(id)}/replay`, { action, ...extra }, 60_000),
  focus: (id: string, state: string | null) => call<{ focus: string | null }>(`${board(id)}/focus`, { state }),
  addMessage: (id: string, text: string) => call<{ message: Message; incident: Incident | null }>(`${board(id)}/messages`, { text }, 40_000),
  assign: (id: string, incident: string, team_id: string, operator: string) => call<Incident>(`${one(id, incident)}/assign`, { team_id, operator }),
  status: (id: string, incident: string, status: IncidentStatus, operator: string) => call<Incident>(`${one(id, incident)}/status`, { status, operator }),
  reply: (id: string, incident: string, language: Language, text: string, operator: string) => call<Incident>(`${one(id, incident)}/reply`, { language, text, operator }),
  location: (id: string, incident: string, place: Place, operator: string) => call<Incident>(`${one(id, incident)}/location`, { ...place, operator }),
  split: (id: string, incident: string, message_id: string, operator: string) => call<Incident>(`${one(id, incident)}/split`, { message_id, operator }),
  reportOpen: (code: string) => call<{ open: boolean; dataset: Dataset }>(`/report/${encodeURIComponent(code)}`),
  report: (code: string, text: string, here?: { lat: number; lon: number }) => call<Receipt>(`/report/${encodeURIComponent(code)}`, { text, ...here }, 40_000),
  events: (id: string) => new EventSource(`${BASE}/api${board(id)}/events`),
};
