import { ChevronsRight, Pause, Play, RotateCcw } from "lucide-react";
import { clock, day, number } from "@/lib/format";
import { useBoard } from "@/lib/store";
import { cx, IconButton } from "../ui";

/** Plays a recorded set of messages as if they were arriving now. Always labelled as a replay. */
export function ReplayBar() {
  const r = useBoard((s) => s.replay);
  const speeds = useBoard((s) => s.speeds);
  const control = useBoard((s) => s.control);
  const busy = useBoard((s) => s.busy);
  const link = useBoard((s) => s.link);
  if (r.dataset === "live") return null;
  const off = !!busy?.startsWith("replay") || link !== "live";
  const done = r.total > 0 && r.position >= r.total;
  return (
    <div role="group" aria-label="Replay controls" className="flex h-9 items-center gap-1 rounded-full border border-line bg-panel pr-1 pl-1 max-lg:h-12 max-lg:w-full max-lg:px-2">
      <IconButton
        label={done ? "Play again from the start" : r.playing ? "Pause the replay" : "Play the replay"}
        icon={done ? RotateCcw : r.playing ? Pause : Play}
        disabled={off}
        className="size-7 rounded-full bg-[#1c4676] text-white hover:bg-[#265c98] max-lg:size-11"
        onClick={async () => {
          if (done) {
            if (await control("restart")) void control("play");
          } else void control(r.playing ? "pause" : "play");
        }}
      />
      <span className="pl-1.5 text-xs font-medium whitespace-nowrap tabular-nums">
        {day(r.clock)}, {clock(r.clock)}
      </span>
      <progress
        aria-label={`${number(r.position)} of ${number(r.total)} messages`}
        value={r.position}
        max={r.total || 1}
        className="mx-2 h-1.5 w-20 appearance-none overflow-hidden rounded-full bg-raised max-lg:min-w-0 max-lg:flex-1 2xl:w-36 [&::-moz-progress-bar]:bg-[#4ea8ff] [&::-webkit-progress-bar]:bg-raised [&::-webkit-progress-value]:bg-[#4ea8ff] motion-safe:[&::-webkit-progress-value]:transition-[inline-size]"
      />
      <span className="text-xs text-ink2 tabular-nums">
        {number(r.position)}/{number(r.total)}
      </span>
      <label className="ml-1">
        <span className="sr-only">Replay speed</span>
        <select
          value={r.speed}
          disabled={off}
          onChange={(e) => void control("speed", { speed: Number(e.target.value) })}
          className={cx("h-7 rounded-full bg-transparent px-1.5 text-xs font-medium text-ink2 hover:text-ink max-lg:h-11")}
        >
          {speeds.map((s) => (
            <option key={s} value={s} className="bg-panel">
              {number(s)}×
            </option>
          ))}
        </select>
      </label>
      <IconButton label="Skip to the end" icon={ChevronsRight} disabled={off || done} className="size-7 rounded-full max-lg:size-11" onClick={() => void control("finish")} />
    </div>
  );
}
