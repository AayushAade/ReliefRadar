/** Dusk over the backwaters, drawn for the foot of the sidebar. */
export function Backwater({ className }: { className?: string }) {
  const palm = (x: number, y: number, s: number, flip = 1) => (
    <g transform={`translate(${x} ${y}) scale(${s * flip} ${s})`}>
      <path d="M0 0C1-16 4-30 9-42" fill="none" stroke="#071022" strokeWidth="2.6" strokeLinecap="round" />
      {[
        "M9-42C2-52-8-54-17-47-8-50 0-48 9-42",
        "M9-42C4-56-4-62-14-62-5-58 3-52 9-42",
        "M9-42C10-56 17-64 27-65 19-60 13-53 9-42",
        "M9-42C18-52 28-53 36-46 27-49 18-48 9-42",
        "M9-42C18-44 26-39 29-30 23-37 16-40 9-42",
        "M9-42C1-44-8-40-12-30-5-37 2-40 9-42",
      ].map((d) => (
        <path key={d} d={d} fill="#071022" stroke="#071022" strokeWidth="1.400" strokeLinejoin="round" />
      ))}
    </g>
  );
  return (
    <svg viewBox="0 0 196 230" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="bw-sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#0b1220" stopOpacity="0" />
          <stop offset="0.55" stopColor="#17305a" />
          <stop offset="0.78" stopColor="#35598f" />
        </linearGradient>
        <linearGradient id="bw-water" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#2c4d80" />
          <stop offset="1" stopColor="#0a1326" />
        </linearGradient>
        <radialGradient id="bw-glow" cx="0.68" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#9cc8f7" stopOpacity="0.5" />
          <stop offset="1" stopColor="#9cc8f7" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="196" height="150" fill="url(#bw-sky)" />
      <rect y="40" width="196" height="150" fill="url(#bw-glow)" />
      <path d="M0 128c20-12 36-15 54-8 18-14 40-16 60-4 22-10 52-10 82 4v30H0Z" fill="#1a3056" opacity="0.8" />
      <path d="M0 140c30-9 62-7 92-2 32-7 70-7 104 0v14H0Z" fill="#0d1b36" />
      <rect y="148" width="196" height="82" fill="url(#bw-water)" />
      {[156, 163, 172, 183].map((y, i) => (
        <path key={y} d={`M${96 + i * 5} ${y}h${46 - i * 8}`} stroke="#a9cdf4" strokeOpacity={0.42 - i * 0.08} strokeWidth="1.200" strokeLinecap="round" />
      ))}
      {palm(18, 150, 1.25)}
      {palm(44, 150, 0.85)}
      {palm(176, 149, 0.8, -1)}
      <path d="M118 158c9 4.500 26 4.500 36-1-3 6.500-7 8-18 8s-15-1.500-18-7Z" fill="#071022" />
      <path d="M136 157v-9m-2.500 0a2.500 2.500 0 1 0 5 0 2.500 2.500 0 1 0-5 0" fill="#071022" stroke="#071022" strokeWidth="1.800" />
    </svg>
  );
}
