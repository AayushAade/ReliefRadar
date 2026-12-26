import { create } from "zustand";
import { api, ApiError, type ReplayAction } from "./api";
import type { BoardEvent, BoardState, Dataset, Incident, IncidentStatus, Language, Message, Meta, Place, Replay, Stats, Team } from "./types";

/** `live` is only ever set by the server's own stream, never assumed. */
export type Link = "connecting" | "live" | "retrying";

interface Toast {
  id: number;
  tone: "ok" | "error" | "info";
  text: string;
}

interface Board {
  phase: "starting" | "ready" | "failed";
  problem: string | null;
  link: Link;
  lastSync: number | null;
  id: string;
  code: string;
  rev: number;
  focus: string | null;
  replay: Replay;
  speeds: number[];
  stats: Stats;
  messages: Message[];
  incidents: Incident[];
  teams: Team[];
  meta: Meta | null;
  selected: string | null;
  region: string;
  operator: string;
  seen: number;
  toasts: Toast[];
  busy: string | null;

  start: () => void;
  retry: () => void;
  select: (id: string | null) => void;
  /** Show one state, or an empty string for all of India. */
  setRegion: (state: string) => void;
  /** Tell the reader which state this board covers. */
  setFocus: (state: string | null) => Promise<boolean>;
  setOperator: (name: string) => void;
  markSeen: () => void;
  toast: (tone: Toast["tone"], text: string) => void;
  dismissToast: (id: number) => void;
  control: (action: ReplayAction, extra?: { speed?: number; dataset?: Dataset }) => Promise<boolean>;
  addMessage: (text: string) => Promise<Message | null>;
  assign: (incident: string, team: string) => Promise<boolean>;
  setStatus: (incident: string, status: IncidentStatus) => Promise<boolean>;
  editReply: (incident: string, language: Language, text: string) => Promise<boolean>;
  setPlace: (incident: string, place: Place) => Promise<boolean>;
  split: (incident: string, message: string) => Promise<boolean>;
}

const KEY = "reliefradar.board";
const NAME = "reliefradar.operator";
const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* Private browsing: the board still works, it just is not remembered. */
  }
};

const noStats: Stats = { total: 0, kept: 0, filtered: 0, duplicates: 0, incidents: 0, active: 0, critical: 0, unlocated: 0, people: 0, people_unknown: 0, resolved: 0 };
const noReplay: Replay = { dataset: "test", playing: false, speed: 60, clock: 0, start: 0, end: 0, position: 0, total: 0 };

let stream: EventSource | null = null;
let watchdog: ReturnType<typeof setTimeout> | undefined;
let queue: BoardEvent[] = [];
let frame = 0;
let refreshing: Promise<void> | null = null;
let toastId = 0;
let started = false;

function put<T extends { id: string }>(rows: T[], changes: Map<string, T>): T[] {
  if (!changes.size) return rows;
  const left = new Map(changes);
  const next = rows.map((r) => {
    const c = left.get(r.id);
    if (c) left.delete(r.id);
    return c ?? r;
  });
  return left.size ? [...next, ...left.values()] : next;
}

export const useBoard = create<Board>((set, get) => {
  const adopt = (s: BoardState) => {
    queue = [];
    write(KEY, s.id);
    const selected = get().selected;
    set({ ...s, phase: "ready", problem: null, lastSync: Date.now(), selected: s.incidents.some((i) => i.id === selected) ? selected : null });
  };

  const refresh = () =>
    (refreshing ??= api
      .state(get().id)
      .then(adopt)
      .catch(async (e: ApiError) => {
        if (e.status === 404) {
          adopt(await api.create(get().replay.dataset));
          connect();
        }
      })
      .finally(() => {
        refreshing = null;
      }));

  /** Apply everything that arrived since the last frame in one update. */
  const flush = () => {
    frame = 0;
    const events = queue;
    queue = [];
    const messages = new Map<string, Message>();
    const incidents = new Map<string, Incident>();
    const teams = new Map<string, Team>();
    let { rev, stats, replay, focus } = get();
    for (const e of events) {
      if (e.rev <= rev) continue;
      if (e.type === "reload" || e.rev !== rev + 1) {
        void refresh();
        return;
      }
      rev = e.rev;
      if (e.type === "message") messages.set(e.data.id, e.data);
      else if (e.type === "incident") incidents.set(e.data.id, e.data);
      else if (e.type === "team") teams.set(e.data.id, e.data);
      else if (e.type === "stats") stats = e.data;
      else if (e.type === "replay") replay = e.data;
      else if (e.type === "focus") focus = e.data;
    }
    const s = get();
    set({ rev, stats, replay, focus, messages: put(s.messages, messages), incidents: put(s.incidents, incidents), teams: put(s.teams, teams), lastSync: Date.now() });
  };

  const connect = () => {
    stream?.close();
    clearTimeout(watchdog);
    const source = api.events(get().id);
    stream = source;
    const lost = (wait: number) => {
      if (stream !== source) return;
      source.close();
      set({ link: "retrying" });
      clearTimeout(watchdog);
      watchdog = setTimeout(connect, wait);
    };
    source.onmessage = (raw) => {
      const event = JSON.parse(raw.data) as BoardEvent;
      clearTimeout(watchdog);
      watchdog = setTimeout(() => lost(0), 30_000); // The server speaks at least every 12 seconds.
      if (event.type === "hello" || event.type === "ping") {
        set({ link: "live", lastSync: Date.now() });
        if (event.rev !== get().rev && !queue.length) void refresh();
        return;
      }
      queue.push(event);
      frame ||= requestAnimationFrame(flush);
      if (document.hidden && queue.length > 200) flush();
    };
    source.onerror = () => lost(2500);
  };

  const open = async () => {
    set({ phase: "starting", problem: null });
    try {
      const known = read(KEY);
      let state: BoardState | null = null;
      if (known) state = await api.state(known).catch((e: ApiError) => (e.status === 404 ? null : Promise.reject(e)));
      const fresh = !state;
      state ??= await api.create("test");
      adopt(state);
      set({ seen: state.messages.length });
      connect();
      if (fresh) void api.replay(state.id, "play").catch(() => undefined);
      void api
        .meta()
        .then((meta) => set({ meta }))
        .catch(() => undefined);
    } catch (e) {
      set({ phase: "failed", problem: (e as Error).message });
    }
  };

  /** Run an action, show what the server said if it refused, and apply its answer when it agrees. */
  const act = async (busy: string, run: () => Promise<Incident>, done?: string): Promise<boolean> => {
    if (get().busy) return false;
    set({ busy });
    try {
      const incident = await run();
      set((s) => ({ incidents: put(s.incidents, new Map([[incident.id, incident]])) }));
      if (done) get().toast("ok", done);
      return true;
    } catch (e) {
      get().toast("error", (e as Error).message);
      return false;
    } finally {
      set({ busy: null });
    }
  };

  return {
    phase: "starting",
    problem: null,
    link: "connecting",
    lastSync: null,
    id: "",
    code: "",
    rev: 0,
    focus: null,
    replay: noReplay,
    speeds: [],
    stats: noStats,
    messages: [],
    incidents: [],
    teams: [],
    meta: null,
    selected: null,
    region: "",
    operator: read(NAME) ?? "Operator",
    seen: 0,
    toasts: [],
    busy: null,

    start: () => {
      if (started) return;
      started = true;
      void open();
    },
    retry: () => void open(),
    select: (selected) => set({ selected }),
    setRegion: (region) => set({ region }),
    setFocus: async (state) => {
      set({ busy: "focus" });
      try {
        set({ focus: (await api.focus(get().id, state)).focus });
        return true;
      } catch (e) {
        get().toast("error", (e as Error).message);
        return false;
      } finally {
        set({ busy: null });
      }
    },
    setOperator: (name) => {
      const operator = name.trim().slice(0, 60) || "Operator";
      write(NAME, operator);
      set({ operator });
    },
    markSeen: () => set((s) => ({ seen: s.messages.length })),
    toast: (tone, text) => {
      const id = ++toastId;
      set((s) => ({ toasts: [...s.toasts.slice(-2), { id, tone, text }] }));
      if (tone !== "error") setTimeout(() => get().dismissToast(id), 4500);
    },
    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
    control: async (action, extra) => {
      set({ busy: `replay:${action}` });
      try {
        const replay = await api.replay(get().id, action, extra);
        set({ replay });
        if (action === "load" || action === "restart") {
          set({ selected: null, region: "" });
          await refresh();
          set({ seen: get().messages.length });
        }
        return true;
      } catch (e) {
        get().toast("error", (e as Error).message);
        return false;
      } finally {
        set({ busy: null });
      }
    },
    addMessage: async (text) => {
      try {
        return (await api.addMessage(get().id, text)).message;
      } catch (e) {
        get().toast("error", (e as Error).message);
        return null;
      }
    },
    assign: (incident, team) => {
      const name = get().teams.find((t) => t.id === team)?.name ?? "Team";
      return act("assign", () => api.assign(get().id, incident, team, get().operator), `${name} assigned to ${incident}`);
    },
    setStatus: (incident, status) => act("status", () => api.status(get().id, incident, status, get().operator)),
    editReply: (incident, language, text) => act("reply", () => api.reply(get().id, incident, language, text, get().operator), text ? "Reply saved" : "Original draft restored"),
    setPlace: (incident, place) => act("location", () => api.location(get().id, incident, place, get().operator), `${incident} moved to ${place.name}`),
    split: (incident, message) => act("split", () => api.split(get().id, incident, message, get().operator), "Report moved to its own incident"),
  };
});
