import type { Dataset, Incident, IncidentStatus, Language, Location, Message, Need, Priority, Reader } from "./types.ts";

const IST = "Asia/Kolkata";
const clockFmt = new Intl.DateTimeFormat("en-IN", { timeZone: IST, hour: "2-digit", minute: "2-digit", hour12: false });
const dayFmt = new Intl.DateTimeFormat("en-IN", { timeZone: IST, day: "numeric", month: "short", year: "numeric" });
const shortDayFmt = new Intl.DateTimeFormat("en-IN", { timeZone: IST, day: "numeric", month: "short" });
const numberFmt = new Intl.NumberFormat("en-IN");

export const clock = (t: number) => clockFmt.format(t * 1000);
export const day = (t: number) => dayFmt.format(t * 1000);
export const shortDay = (t: number) => shortDayFmt.format(t * 1000);
export const number = (n: number) => numberFmt.format(n);

/** How long ago, measured against the board's own clock, so a replay of 2018 reads correctly. */
export function ago(then: number, now: number): string {
  const s = Math.max(0, now - then);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return `${d} ${d === 1 ? "day" : "days"} ago`;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;

export function list(items: string[]): string {
  return items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

export const LANGUAGE: Record<Language, { name: string; own: string; short: string }> = {
  en: { name: "English", own: "English", short: "EN" },
  ml: { name: "Malayalam", own: "മലയാളം", short: "ML" },
  hi: { name: "Hindi", own: "हिन्दी", short: "HI" },
  as: { name: "Assamese", own: "অসমীয়া", short: "AS" },
  bn: { name: "Bengali", own: "বাংলা", short: "BN" },
  gu: { name: "Gujarati", own: "ગુજરાતી", short: "GU" },
  kn: { name: "Kannada", own: "ಕನ್ನಡ", short: "KN" },
  mr: { name: "Marathi", own: "मराठी", short: "MR" },
  or: { name: "Odia", own: "ଓଡ଼ିଆ", short: "OR" },
  pa: { name: "Punjabi", own: "ਪੰਜਾਬੀ", short: "PA" },
  ta: { name: "Tamil", own: "தமிழ்", short: "TA" },
  te: { name: "Telugu", own: "తెలుగు", short: "TE" },
  ur: { name: "Urdu", own: "اردو", short: "UR" },
  xx: { name: "Another language", own: "Another language", short: "?" },
};
export const NEED: Record<Need, string> = { rescue: "Rescue", medical: "Medical", water: "Drinking water", food: "Food", shelter: "Shelter", supplies: "Supplies" };
export const PRIORITY: Record<Priority, { name: string; color: string; rank: number }> = {
  critical: { name: "Critical", color: "#FF4D5A", rank: 0 },
  high: { name: "High", color: "#FF9F43", rank: 1 },
  medium: { name: "Medium", color: "#38A9F5", rank: 2 },
  low: { name: "Low", color: "#8293A8", rank: 3 },
};
export const PRIORITIES = Object.keys(PRIORITY) as Priority[];
export const STATUS: Record<IncidentStatus, string> = {
  pending_review: "Pending review",
  assigned: "Assigned",
  in_progress: "In progress",
  resolved: "Resolved",
  dismissed: "Dismissed",
};
export const DATASET: Record<Dataset, { name: string; note: string }> = {
  test: { name: "Test messages", note: "40 messages written for testing, from 14 states and in 12 languages. Not real reports." },
  humaid: { name: "Real tweets, Aug 2018", note: "Tweets from the 2018 Kerala floods, from the HumAID research dataset. Names and numbers are masked." },
  live: { name: "Live board", note: "Starts empty and fills from the public report form, the add-message box or a connected source." },
};
export const READER: Record<Reader, string> = {
  rules: "Keyword rules",
  model: "Trained filter",
  safety_rule: "Safety rule",
  gemini: "Gemini",
  groq: "Groq",
};
export const PRECISION: Record<Location["precision"], string> = {
  gps: "Exact position shared",
  place: "Placed at the centre of the town or village",
  district: "Only the district is known",
  none: "No place found in the message",
};

export const isOpen = (i: Incident) => i.status !== "resolved" && i.status !== "dismissed";

export function people(x: { people: number | null; families: number | null; area_report: boolean }): string {
  if (x.people) return plural(x.people, "person", "people");
  if (x.families) return plural(x.families, "family", "families");
  return x.area_report ? "Area report" : "Number not given";
}

export function place(l: Location): string {
  const whole = !l.name || l.precision === "district";
  const parts = [whole ? l.district && `${l.district} district` : l.name, !whole && l.name !== l.district ? l.district : null];
  // Cities that are their own state or district read badly twice: "Delhi, Delhi".
  if (l.state && !parts.some((p) => p === l.state || p === `${l.state} district`)) parts.push(l.state);
  if (l.unsure) return `${[l.unsure, l.state].filter(Boolean).join(", ")}, exact place not confirmed`;
  if (!l.name && !l.district) return l.state ? `Somewhere in ${l.state}` : "Location unknown";
  return parts.filter(Boolean).join(", ");
}

/** One sentence on how well the place is known. */
export function located(l: Location): string {
  if (l.set_by_operator) return "Placed by an operator";
  if (l.unsure) return `${l.choices ? `${number(l.choices)} places` : "Several places"} in ${l.state ?? "India"} are called ${l.unsure}. Ask which one`;
  if (l.precision === "none" && l.state) return "Only the state is known";
  if (l.precision === "place" && l.also) return `${PRECISION.place}. ${l.also === 1 ? "Another town has" : `${l.also} other towns have`} this name`;
  return PRECISION[l.precision];
}

/** Most urgent first, then the one that has waited longest. */
export const byUrgency = (a: Incident, b: Incident) => b.score - a.score || a.created_at - b.created_at || a.id.localeCompare(b.id);

export function headline(i: Incident): string {
  const main = i.needs[0] ? NEED[i.needs[0]] : "Help";
  const { name, district, unsure, state } = i.location;
  if (unsure && !name) return `${main} needed in ${unsure}, place unclear`;
  const where = name ?? district ?? state;
  return where ? `${main} needed in ${where}` : `${main} needed, place unknown`;
}

export function outcome(m: Message): string {
  if (m.status === "processing") return "Reading";
  if (m.status === "failed") return "Could not be read";
  if (m.status === "duplicate") return "Same message again";
  return m.decision?.reason ?? "";
}

export interface Piece {
  text: string;
  kind: string | null;
}
/** Split a message into plain and highlighted pieces. Offsets count characters, not UTF-16 units. */
export function pieces(text: string, spans: { start: number; end: number; kind: string }[]): Piece[] {
  const chars = Array.from(text);
  const out: Piece[] = [];
  let at = 0;
  for (const s of [...spans].sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (s.start < at || s.end > chars.length || s.end <= s.start) continue;
    if (s.start > at) out.push({ text: chars.slice(at, s.start).join(""), kind: null });
    out.push({ text: chars.slice(s.start, s.end).join(""), kind: s.kind });
    at = s.end;
  }
  if (at < chars.length) out.push({ text: chars.slice(at).join(""), kind: null });
  return out;
}

/** "Same place, Thiruvalla" reads as "same place (Thiruvalla)" inside a sentence. */
export const because = (reasons: string[]) => list(reasons.map((r) => (r.charAt(0).toLowerCase() + r.slice(1)).replace(/, (.+)$/, " ($1)")));
