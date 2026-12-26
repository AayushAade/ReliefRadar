import { useId } from "react";

/** Two overlapping waves: many signals, one direction. */
export function Mark({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 88 44" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}a`} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#B9E6FF" />
          <stop offset="0.55" stopColor="#55B7FF" />
          <stop offset="1" stopColor="#2F7FE8" />
        </linearGradient>
        <linearGradient id={`${id}b`} x1="0" x2="1" y1="0" y2="0.6">
          <stop offset="0" stopColor="#1C4FA8" />
          <stop offset="1" stopColor="#3E9BF5" />
        </linearGradient>
      </defs>
      <path d="M3 27C10 17 19 14 29 18c13 5 20 18 33 20 9 1.300 17-3 23-11-4 10-13 16.500-24 16C45 42.300 38 28 26 23.500 17 20 9 22 3 27Z" fill={`url(#${id}b)`} />
      <path
        d="M8 19C14 7 25 0 38 3c14 3.200 19 18 31 21 6.500 1.600 12-.8 16-6-2.500 9-10 14.500-19.500 13.500C50 30 46 13.500 33 10 23 7.300 14 11.500 8 19Z"
        fill={`url(#${id}a)`}
      />
    </svg>
  );
}

export function Wordmark({ compact }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <Mark className={compact ? "h-5 w-10" : "h-6 w-12"} />
      <span className="text-[17px] font-bold tracking-[-0.02em] text-ink">ReliefRadar</span>
    </span>
  );
}
