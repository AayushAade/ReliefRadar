import { useEffect, useMemo, useState } from "react";
import { byUrgency, isOpen } from "./format";
import { useBoard } from "./store";
import type { Incident, Message } from "./types";

/** Incidents in the chosen district, most urgent first. */
export function useIncidents(): Incident[] {
  const incidents = useBoard((s) => s.incidents);
  const region = useBoard((s) => s.region);
  return useMemo(() => incidents.filter((i) => !region || i.location.district === region).sort(byUrgency), [incidents, region]);
}

export function useQueue(): Incident[] {
  const incidents = useIncidents();
  return useMemo(() => incidents.filter(isOpen).sort((a, b) => Number(a.status !== "pending_review") - Number(b.status !== "pending_review") || byUrgency(a, b)), [incidents]);
}

/** Newest first. With a district chosen, only messages that belong to it. */
export function useMessages(): Message[] {
  const messages = useBoard((s) => s.messages);
  const region = useBoard((s) => s.region);
  return useMemo(() => {
    const rows = region ? messages.filter((m) => m.extraction?.location.district === region) : messages;
    return [...rows].reverse();
  }, [messages, region]);
}

export function useMedia(query: string): boolean {
  const [hit, setHit] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const on = () => setHit(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, [query]);
  return hit;
}

export function useTitle(title: string) {
  useEffect(() => {
    document.title = title;
  }, [title]);
}

/** The wall clock, for the parts that are about now and not about the replay. */
export function useNow(every = 15_000): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(t);
  }, [every]);
  return now;
}
