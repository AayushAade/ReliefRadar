import { CircleSlash, Copy, LifeBuoy, LoaderCircle, TriangleAlert } from "lucide-react";
import { ago, outcome, pieces } from "@/lib/format";
import type { Message } from "@/lib/types";
import { cx, LanguageTag } from "../ui";

const MARK: Record<string, string> = {
  need: "decoration-[#4ea8ff] bg-[#4ea8ff]/14",
  danger: "decoration-[#ff6b75] bg-[#ff4d5a]/14",
  people: "decoration-[#c3a6ff] bg-[#8f6bff]/16",
  place: "decoration-[#4fdcae] bg-[#2dd4a0]/13",
  landmark: "decoration-[#4fdcae] bg-[#2dd4a0]/13",
  vulnerable: "decoration-[#ffb469] bg-[#ff9f43]/14",
};
export const MARK_NAME = { need: "Need", danger: "Danger", people: "People", place: "Place or landmark", vulnerable: "At higher risk" };

/** The message as received, with the words the reader relied on underlined. */
export function MessageText({ message, marked = true, className }: { message: Message; marked?: boolean; className?: string }) {
  const parts = marked ? pieces(message.text, message.extraction?.spans ?? []) : [{ text: message.text, kind: null }];
  return (
    <span lang={message.romanised ? `${message.language}-Latn` : message.language} className={cx("break-words", className)}>
      {parts.map((p, n) =>
        p.kind ? (
          <mark
            key={n}
            title={MARK_NAME[(p.kind === "landmark" ? "place" : p.kind) as keyof typeof MARK_NAME]}
            className={cx("rounded-[3px] text-inherit underline decoration-2 underline-offset-[3px]", MARK[p.kind])}
          >
            {p.text}
          </mark>
        ) : (
          p.text
        ),
      )}
    </span>
  );
}

export function Outcome({ message, className }: { message: Message; className?: string }) {
  const look = {
    kept: { icon: LifeBuoy, text: "Kept", tone: "bg-[#0e3029] text-[#6fe3bd]" },
    filtered: { icon: CircleSlash, text: "Filtered", tone: "bg-raised text-ink2" },
    duplicate: { icon: Copy, text: "Repeat", tone: "bg-[#0f2a42] text-[#8ecfff]" },
    processing: { icon: LoaderCircle, text: "Reading", tone: "bg-raised text-ink2" },
    failed: { icon: TriangleAlert, text: "Unread", tone: "bg-[#33260f] text-[#f9cf86]" },
  }[message.status];
  return (
    <span className={cx("inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2 text-[11px] font-semibold", look.tone, className)}>
      <look.icon className={cx("size-3", message.status === "processing" && "motion-safe:animate-spin")} aria-hidden />
      {look.text}
    </span>
  );
}

export function FeedRow({ message, now, active, onOpen, tall }: { message: Message; now: number; active?: boolean; onOpen: (m: Message) => void; tall?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(message)}
      aria-current={active || undefined}
      className={cx(
        "flex h-full w-full items-center gap-3 border-b border-sep px-4 text-left hover:bg-hover/60",
        active && "bg-[#172640] shadow-[inset_3px_0_0_#55b7ff]",
        message.status === "filtered" && "text-ink2",
      )}
    >
      <LanguageTag value={message.language} />
      <span className="min-w-0 flex-1">
        <span lang={message.romanised ? `${message.language}-Latn` : message.language} className={cx("block", tall ? "line-clamp-2 leading-[1.45]" : "truncate")}>
          {message.text}
        </span>
        <span className="block truncate text-[11px] text-ink3">
          {ago(message.at, now)}
          {message.incident_id ? `, ${message.incident_id}` : `, ${outcome(message).toLowerCase()}`}
        </span>
      </span>
      <Outcome message={message} />
    </button>
  );
}
