import { AlertTriangle, Check, CircleCheck, Info, LoaderCircle, X, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { LANGUAGE, PRIORITY, STATUS } from "@/lib/format";
import { useBoard } from "@/lib/store";
import type { IncidentStatus, Language, Priority } from "@/lib/types";

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

const LOOK = {
  primary: "bg-[#1d6fc7] text-white hover:bg-[#2479d4] font-semibold",
  act: "text-white font-semibold bg-[linear-gradient(100deg,#c2540a_0%,#c03a5c_52%,#7a3fd6_100%)] hover:brightness-110",
  plain: "border border-line bg-panel2 text-ink hover:border-line2 hover:bg-hover",
  quiet: "text-ink2 hover:bg-hover hover:text-ink",
  danger: "border border-[#6b2a37] bg-[#2a1620] text-[#ff9aa2] hover:bg-[#3a1c28]",
} as const;

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  look?: keyof typeof LOOK;
  size?: "sm" | "md" | "lg";
  icon?: LucideIcon;
  busy?: boolean;
}

export function Button({ look = "plain", size = "md", icon: Icon, busy, className, children, disabled, ...rest }: ButtonProps) {
  const shape = { sm: "h-8 px-3 text-xs gap-1.5", md: "h-9 px-3.5 text-[13px] gap-2", lg: "h-11 px-5 text-sm gap-2" }[size];
  return (
    <button
      type="button"
      className={cx("press inline-flex shrink-0 items-center justify-center rounded-control whitespace-nowrap disabled:opacity-50", shape, LOOK[look], className)}
      disabled={disabled || busy}
      {...rest}
    >
      {busy ? <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden /> : Icon ? <Icon className="size-4 shrink-0" aria-hidden /> : null}
      {children}
    </button>
  );
}

export function IconButton({ label, icon: Icon, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; icon: LucideIcon }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx("press grid size-9 shrink-0 place-items-center rounded-control text-ink2 hover:bg-hover hover:text-ink disabled:opacity-40", className)}
      {...rest}
    >
      <Icon className="size-4" aria-hidden />
    </button>
  );
}

const PRIORITY_LOOK: Record<Priority, string> = {
  critical: "bg-[#3a1620] text-[#ff8d95] border-[#7a2836]",
  high: "bg-[#35230f] text-[#ffbd7d] border-[#6f4819]",
  medium: "bg-[#0f2a42] text-[#82cbff] border-[#1f5078]",
  low: "bg-[#1a2536] text-[#b2bfd1] border-[#34445c]",
};
export function PriorityBadge({ value, className }: { value: Priority; className?: string }) {
  return (
    <span className={cx("inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold", PRIORITY_LOOK[value], className)}>
      <span className="size-1.5 rounded-full" style={{ background: PRIORITY[value].color }} />
      {PRIORITY[value].name}
    </span>
  );
}

const STATUS_LOOK: Record<IncidentStatus, string> = {
  pending_review: "text-[#f7c66f]",
  assigned: "text-[#82cbff]",
  in_progress: "text-[#b9a5ff]",
  resolved: "text-[#5fe0b8]",
  dismissed: "text-ink3",
};
export function StatusText({ value, className }: { value: IncidentStatus; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap", STATUS_LOOK[value], className)}>
      <span className="size-1.5 rounded-full bg-current" />
      {STATUS[value]}
    </span>
  );
}

/** The letters say which language it is. The colour only separates neighbours in a list. */
const LANGUAGE_LOOK: Record<Language, string> = {
  en: "bg-[#12385f] text-[#9ad2ff]",
  ml: "bg-[#10403c] text-[#7fe3cf]",
  hi: "bg-[#33265f] text-[#c6b5ff]",
  mr: "bg-[#33265f] text-[#c6b5ff]",
  gu: "bg-[#33265f] text-[#c6b5ff]",
  pa: "bg-[#33265f] text-[#c6b5ff]",
  ta: "bg-[#10403c] text-[#7fe3cf]",
  te: "bg-[#10403c] text-[#7fe3cf]",
  kn: "bg-[#10403c] text-[#7fe3cf]",
  bn: "bg-[#4a2350] text-[#efb4f2]",
  as: "bg-[#4a2350] text-[#efb4f2]",
  or: "bg-[#4a2350] text-[#efb4f2]",
  ur: "bg-[#33265f] text-[#c6b5ff]",
  xx: "bg-[#2a3648] text-[#d5deea]",
};
export function LanguageTag({ value, className }: { value: Language; className?: string }) {
  return (
    <span title={LANGUAGE[value].name} className={cx("grid size-7 shrink-0 place-items-center rounded-icon text-[11px] font-bold", LANGUAGE_LOOK[value], className)}>
      <span aria-hidden>{LANGUAGE[value].short}</span>
      <span className="sr-only">{LANGUAGE[value].name}</span>
    </span>
  );
}

export function Chip({ children, tone = "plain", className }: { children: ReactNode; tone?: "plain" | "warn" | "ok" | "info"; className?: string }) {
  const look = {
    plain: "bg-raised text-ink2 border-line",
    warn: "bg-[#33260f] text-[#f9cf86] border-[#5d4719]",
    ok: "bg-[#0e3029] text-[#6fe3bd] border-[#1d5447]",
    info: "bg-[#0f2a42] text-[#8ecfff] border-[#1f4a6e]",
  }[tone];
  return (
    <span className={cx("inline-flex h-6 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium whitespace-nowrap", look, className)}>{children}</span>
  );
}

export function Panel({
  title,
  icon: Icon,
  action,
  children,
  className,
  bodyClass,
  label,
}: {
  title?: string;
  icon?: LucideIcon;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClass?: string;
  label?: string;
}) {
  return (
    <section aria-label={label ?? title} className={cx("panel flex min-h-0 min-w-0 flex-col", className)}>
      {title && (
        <header className="flex h-[52px] shrink-0 items-center gap-2.5 px-4">
          {Icon && <Icon className="size-[18px] text-[#6cc0ff]" aria-hidden />}
          <h2 className="truncate text-base font-semibold tracking-[-0.01em]">{title}</h2>
          <div className="ml-auto flex items-center gap-2">{action}</div>
        </header>
      )}
      <div className={cx("min-h-0 flex-1", bodyClass)}>{children}</div>
    </section>
  );
}

export function Empty({ icon: Icon, title, children, className }: { icon: LucideIcon; title: string; children?: ReactNode; className?: string }) {
  return (
    <div className={cx("grid h-full place-items-center p-6 text-center", className)}>
      <div className="max-w-[34ch]">
        <Icon className="mx-auto mb-3 size-6 text-ink3" aria-hidden />
        <p className="font-medium text-ink">{title}</p>
        {children && <div className="mt-1 text-xs text-ink2">{children}</div>}
      </div>
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  label: string;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cx("inline-flex rounded-control border border-line bg-panel2 p-0.5", className)}>
      {options.map((o, n) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          tabIndex={o.value === value ? 0 : -1}
          onClick={() => onChange(o.value)}
          onKeyDown={(e) => {
            const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
            if (!step) return;
            e.preventDefault();
            const next = (n + step + options.length) % options.length;
            onChange(options[next]!.value);
            (e.currentTarget.parentElement?.children[next] as HTMLElement).focus();
          }}
          className={cx(
            "press h-7 rounded-[7px] px-2.5 text-xs font-medium whitespace-nowrap max-md:h-10 max-md:px-3",
            o.value === value ? "bg-[#1f4f86] text-white" : "text-ink2 hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A native modal: the browser handles focus, Escape and the page behind it. */
export function Dialog({ open, onClose, title, children, className }: { open: boolean; onClose: () => void; title: string; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = `dialog-${title.replace(/\W+/g, "-").toLowerCase()}`;
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className={cx("sheet", className)} aria-labelledby={id} onClose={onClose} {...({ closedby: "any" } as object)}>
      {open && (
        <>
          <header className="flex items-start gap-3 px-5 pt-5">
            <h1 id={id} className="text-[17px] leading-snug font-[650] tracking-[-0.01em]">
              {title}
            </h1>
            <IconButton label="Close" icon={X} className="-mt-1.5 -mr-2 ml-auto" onClick={onClose} />
          </header>
          <div className="px-5 pt-3 pb-5">{children}</div>
        </>
      )}
    </dialog>
  );
}

export function Toasts() {
  const toasts = useBoard((s) => s.toasts);
  const dismiss = useBoard((s) => s.dismissToast);
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[min(360px,calc(100vw-32px))] flex-col gap-2 max-md:bottom-20">
      {toasts.map((t) => {
        const Icon = t.tone === "ok" ? CircleCheck : t.tone === "error" ? AlertTriangle : Info;
        return (
          <div key={t.id} className="arrive pointer-events-auto flex items-start gap-3 rounded-card border border-line2 bg-raised p-3 shadow-[0_18px_40px_-12px_rgb(0_0_0/0.7)]">
            <Icon className={cx("mt-0.5 size-4 shrink-0", t.tone === "ok" ? "text-ok" : t.tone === "error" ? "text-critical" : "text-info")} aria-hidden />
            <p className="min-w-0 flex-1">{t.text}</p>
            <button type="button" aria-label="Dismiss" onClick={() => dismiss(t.id)} className="-m-1 rounded p-1 text-ink3 hover:text-ink">
              <X className="size-3.5" aria-hidden />
            </button>
          </div>
        );
      })}
    </div>
  );
}

/** Copies text and says so in place. */
export function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const toast = useBoard((s) => s.toast);
  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 1600);
    } catch {
      toast("error", "The browser blocked copying. Select the text and copy it by hand.");
    }
  };
  return { copied, copy };
}
export const CopiedIcon = Check;

/** Counts to a new value over 400 ms. The final number is what assistive tech reads. */
export function Count({ value, format = (n) => n.toLocaleString("en-IN") }: { value: number; format?: (n: number) => string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value || matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden) {
      from.current = value;
      setShown(value);
      return;
    }
    const t0 = performance.now();
    let raf = requestAnimationFrame(function step(t) {
      const p = Math.min(1, (t - t0) / 400);
      const now = Math.round(start + (value - start) * (1 - (1 - p) ** 3));
      from.current = now;
      setShown(now);
      if (p < 1) raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return (
    <>
      <span aria-hidden className="tabular-nums">
        {format(shown)}
      </span>
      <span className="sr-only">{format(value)}</span>
    </>
  );
}
