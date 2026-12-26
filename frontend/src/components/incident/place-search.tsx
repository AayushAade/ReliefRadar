import { MapPin, Search } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { api } from "@/lib/api";
import { useBoard } from "@/lib/store";
import type { Place } from "@/lib/types";

/** Lets a person set the place, from the same list of places in India the reader uses. */
export function PlaceSearch({ onPick, busy, start = "" }: { onPick: (p: Place) => void; busy?: boolean; start?: string }) {
  const id = useId();
  const focus = useBoard((s) => s.focus);
  const [q, setQ] = useState(start);
  const [found, setFound] = useState<Place[] | null>(null);
  useEffect(() => {
    if (q.trim().length < 2) return setFound(null);
    let stale = false;
    const t = setTimeout(() => {
      api.places(q.trim(), focus).then(
        (r) => !stale && setFound(r),
        () => !stale && setFound([]),
      );
    }, 180);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [q, focus]);
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs text-ink2">
        Town, village or area anywhere in India
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-ink3" aria-hidden />
        <input id={id} autoFocus value={q} onChange={(e) => setQ(e.target.value)} className="field pl-9" placeholder="For example, Majuli" autoComplete="off" />
      </div>
      <p className="mt-1.5 text-xs text-ink3">For a common name, add the district or state after a comma: Rampur, Bihar.</p>
      <ul className="scroll mt-2 max-h-52" aria-label="Matching places">
        {found?.map((p) => (
          <li key={`${p.name}${p.district}${p.state}${p.lat}`}>
            <button type="button" disabled={busy} onClick={() => onPick(p)} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-hover">
              <MapPin className="size-4 shrink-0 text-ink3" aria-hidden />
              <span className="shrink-0 font-medium">{p.name}</span>
              <span className="ml-auto truncate text-xs text-ink2">{[p.district !== p.name && p.district, p.state !== p.name && p.state].filter(Boolean).join(", ")}</span>
            </button>
          </li>
        ))}
        {found?.length === 0 && <li className="px-2.5 py-2 text-xs text-ink2">No place with that name. Try another spelling or a nearby town.</li>}
      </ul>
    </div>
  );
}
