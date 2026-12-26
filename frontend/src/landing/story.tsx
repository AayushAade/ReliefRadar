import { Check, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { LanguageTag, PriorityBadge, Chip } from "@/components/ui";
import type { Language } from "@/lib/types";
import { STEPS } from "./journey";
import type { Relief } from "./scene";

const ORDER = ["hero", "flood", "listen", "understand", "connect", "respond"] as const;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The first screen's messages, each tied to its place on the model. */
const FLOATS: { lang: Language; text: string; place: string; lon: number; lat: number; className: string }[] = [
  { lang: "hi", text: "घर में पानी भर गया है, मदद चाहिए", place: "Darbhanga, Bihar", lon: 85.9, lat: 26.15, className: "top-[13%] right-[33%]" },
  { lang: "as", text: "পানী বাঢ়ি আছে, সহায় লাগে", place: "Majuli, Assam", lon: 94.17, lat: 26.95, className: "top-[17%] right-[4%]" },
  {
    lang: "en",
    text: "Family of 6 trapped on the terrace near St Thomas church. Water is rising fast.",
    place: "Chengannur, Kerala",
    lon: 76.615,
    lat: 9.318,
    className: "bottom-[13%] right-[4%]",
  },
];

const MARK = { people: "bg-[#8f6bff]/20 decoration-[#c3a6ff]", danger: "bg-[#ff4d5a]/18 decoration-[#ff6b75]", place: "bg-[#2dd4a0]/16 decoration-[#4fdcae]" };
const M = ({ k, children }: { k: keyof typeof MARK; children: ReactNode }) => (
  <mark className={`rounded-[3px] text-inherit underline decoration-2 underline-offset-4 ${MARK[k]}`}>{children}</mark>
);

function Said({ lang, children, note, out }: { lang: Language; children: ReactNode; note?: string; out?: boolean }) {
  return (
    <div className={`lp-card flex gap-3 p-3.5 text-[15px] leading-normal ${out ? "lp-drop" : ""}`}>
      <LanguageTag value={lang} />
      <div className="min-w-0">
        <p lang={lang}>{children}</p>
        {note && <p className="mt-1 text-[13px] text-ink3">{note}</p>}
      </div>
    </div>
  );
}

export function Story({ hero }: { hero: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const relief = useRef<Relief | null>(null);
  const lines = useRef<(SVGPathElement | null)[]>([]);
  const ends = useRef<(SVGCircleElement | null)[]>([]);
  const cards = useRef<(HTMLElement | null)[]>([]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [chapter, setChapter] = useState(0);
  const [paused, setPaused] = useState(calm);

  useEffect(() => {
    let gone = false;
    const el = canvas.current;
    const box = root.current;
    if (!el || !box) return;
    const steps = ORDER.map((k) => STEPS[k]!);

    /** Where the reader is, from the middles of the chapters. */
    const measure = () => {
      const chapters = [...box.querySelectorAll<HTMLElement>(".lp-chapter")];
      const eye = innerHeight / 2;
      const mids = chapters.map((c) => {
        const r = c.getBoundingClientRect();
        return r.top + r.height / 2;
      });
      let p = 0;
      for (let i = 0; i < mids.length - 1; i++) if (eye >= mids[i]!) p = i + Math.min(1, (eye - mids[i]!) / (mids[i + 1]! - mids[i]!));
      const near = Math.round(p);
      setChapter(near);
      relief.current?.set({ progress: calm() ? near : p });
    };

    /** Tie each floating message to its place, as the picture moves. */
    let frame = 0;
    const track = (project: (lon: number, lat: number, lift: number) => { x: number; y: number }) => {
      if (innerWidth < 1100 || scrollY > innerHeight) return;
      frame++;
      FLOATS.forEach((f, i) => {
        const card = cards.current[i];
        const line = lines.current[i];
        const end = ends.current[i];
        if (!card || !line || !end) return;
        const to = project(f.lon, f.lat, 0.012);
        const x = card.offsetLeft + card.offsetWidth / 2;
        const below = card.offsetTop + card.offsetHeight / 2 < to.y;
        const y = below ? card.offsetTop + card.offsetHeight : card.offsetTop;
        const bend = (to.y - y) * 0.55;
        line.setAttribute(
          "d",
          `M${x.toFixed(1)},${y.toFixed(1)}C${x.toFixed(1)},${(y + bend).toFixed(1)} ${to.x.toFixed(1)},${(to.y - bend * 0.6).toFixed(1)} ${to.x.toFixed(1)},${to.y.toFixed(1)}`,
        );
        end.setAttribute("cx", to.x.toFixed(1));
        end.setAttribute("cy", to.y.toFixed(1));
      });
    };

    // The words come first: the model loads once the page has painted.
    const begin = () =>
      import("./scene")
        .then(({ createRelief }) => (gone ? null : createRelief(el, steps, () => !gone && setReady(true), track)))
        .then((r) => {
          if (!r) return;
          if (gone) return r.dispose();
          relief.current = r;
          r.set({ still: calm() });
          measure();
        })
        .catch(() => !gone && setFailed(true));
    const wait = requestAnimationFrame(() => setTimeout(begin, 60));
    const resized = () => {
      relief.current?.resize();
      measure();
    };
    addEventListener("scroll", measure, { passive: true });
    addEventListener("resize", resized);
    measure();
    return () => {
      gone = true;
      cancelAnimationFrame(wait);
      removeEventListener("scroll", measure);
      removeEventListener("resize", resized);
      relief.current?.dispose();
      relief.current = null;
    };
  }, []);

  useEffect(() => relief.current?.set({ still: paused }), [paused, ready]);

  const go = (i: number) => root.current?.querySelectorAll(".lp-chapter")[i]?.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" });

  return (
    <div ref={root} className="relative overflow-x-clip">
      <div className="lp-stage" data-ready={ready} data-chapter={chapter}>
        <canvas ref={canvas} role="img" aria-label="A model of India made from real elevation data, with messages arriving above it and gathering into incidents." />
        {failed && (
          <img
            src="/img/relief.webp"
            alt="A model of India made from real elevation data"
            className="absolute inset-y-0 right-0 h-full w-full object-cover opacity-80 min-[900px]:w-[70%]"
          />
        )}
        <svg className="lp-lines" aria-hidden="true">
          {FLOATS.map((f, i) => (
            <g key={f.place}>
              <path ref={(n) => void (lines.current[i] = n)} fill="none" stroke="#7cc3ff" strokeOpacity="0.55" strokeWidth="1.25" strokeDasharray="3 4" />
              <circle ref={(n) => void (ends.current[i] = n)} r="4" fill="#dff1ff" stroke="#4ea8ff" strokeWidth="2" />
            </g>
          ))}
        </svg>
        {FLOATS.map((f, i) => (
          <figure key={f.place} ref={(n) => void (cards.current[i] = n)} className={`lp-card lp-float ${f.className}`} aria-hidden={chapter !== 0}>
            <blockquote lang={f.lang}>{f.text}</blockquote>
            <figcaption className="mt-1.5 flex items-center gap-2 text-[13px] text-ink3">
              <LanguageTag value={f.lang} className="!size-5 !rounded-md !text-[10px]" />
              {f.place}
            </figcaption>
          </figure>
        ))}
        <div className="absolute right-[var(--side)] bottom-5 z-10 flex items-center gap-3 text-[13px] text-ink3 max-[899px]:inset-x-[var(--side)] max-[899px]:top-[76px] max-[899px]:bottom-auto max-[899px]:justify-end">
          <span className="max-[899px]:hidden">Real elevation, heights drawn 30 times taller. Messages are examples.</span>
          {!calm() && !failed && (
            <button
              type="button"
              onClick={() => setPaused((v) => !v)}
              aria-label={paused ? "Play the moving picture" : "Pause the moving picture"}
              className="press grid size-10 place-items-center rounded-full border border-line bg-panel text-ink2 hover:text-ink max-md:size-11"
            >
              {paused ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
            </button>
          )}
        </div>
        <nav
          aria-label="Steps"
          className={`absolute bottom-5 left-[var(--side)] z-10 transition-opacity duration-300 max-[1099px]:hidden ${chapter < 2 ? "pointer-events-none opacity-0" : ""}`}
          inert={chapter < 2}
        >
          <ol className="flex text-[14px]">
            {["Listen", "Understand", "Connect", "Respond"].map((n, i) => (
              <li key={n}>
                <button
                  type="button"
                  aria-current={chapter === i + 2 ? "step" : undefined}
                  onClick={() => go(i + 2)}
                  className="h-10 border-t-2 border-line2 pr-9 text-left text-ink3 transition-colors duration-300 hover:text-ink aria-[current]:border-[#55b7ff] aria-[current]:font-semibold aria-[current]:text-ink"
                >
                  {n}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      </div>

      <section className="lp-chapter" id="top">
        {hero}
      </section>

      <section className="lp-chapter" id="about" aria-labelledby="flood">
        <div className="lp-words">
          <h2 id="flood" className="lp-h2">
            When rivers rise, the pleas for help outrun the people reading them
          </h2>
          <p className="lp-copy mt-6">
            In an average year, floods in India{" "}
            <a
              href="https://cwc.gov.in/sites/default/files/flood-management-india-statistical-report-2023.pdf"
              className="text-ink underline decoration-line2 underline-offset-4 hover:decoration-focus"
            >
              claim 1,666 lives and cover 7.4 million hectares
            </a>
            , by the Central Water Commission's count for 1953 to 2021.
          </p>
          <p className="lp-copy mt-4">
            In Kerala in 2018, families posted their location wherever they could. Volunteers had to work out who each person was, where they were and how urgent it was. Alerts
            were scattered across accounts, and{" "}
            <a
              href="https://caravanmagazine.in/vantage/how-social-media-was-vital-to-rescue-efforts-during-the-kerala-floods"
              className="text-ink underline decoration-line2 underline-offset-4 hover:decoration-focus"
            >
              many went unnoticed
            </a>
            .
          </p>
          <p className="mt-6 flex items-start gap-3 text-[14px] text-ink3">
            <span className="mt-1.5 h-2.5 w-6 shrink-0 rounded-full bg-[#3a9df5]" aria-hidden />
            Bright blue marks land less than 20 metres above the sea. It shows how low the coasts and deltas lie, not where water will go.
          </p>
        </div>
      </section>

      <section className="lp-chapter" id="how" data-side="right" aria-labelledby="listen">
        <div className="lp-words">
          <h2 id="listen" className="lp-h2">
            Listen
          </h2>
          <p className="lp-copy mt-5">
            Messages arrive in English and in the languages people speak at home, often mixed, misspelt or typed in Latin letters. Phone numbers and names are hidden before
            anything is stored.
          </p>
          <div className="mt-7 space-y-3">
            <Said lang="ta" note="Phone number hidden">
              வேளச்சேரியில் 4 பேர் மொட்டை மாடியில் சிக்கியுள்ளோம், தண்ணீர் ஏறுகிறது, படகு வேண்டும்
            </Said>
            <Said lang="hi" note="Hindi in Latin letters">
              <span lang="hi-Latn">Darbhanga mein ghar me paani bhar gaya hai, hum 5 log phanse hain, madad chahiye</span>
            </Said>
          </div>
        </div>
      </section>

      <section className="lp-chapter" aria-labelledby="understand">
        <div className="lp-words">
          <h2 id="understand" className="lp-h2">
            Understand
          </h2>
          <p className="lp-copy mt-5">
            Prayers, news and offers of help are set aside. In what is left, ReliefRadar finds the need, the people, the danger and the place, and shows which words it relied on.
          </p>
          <div className="mt-7 space-y-3">
            <Said lang="en">
              <M k="people">Family of 6</M> <M k="danger">trapped</M> on the <M k="danger">terrace</M> near <M k="place">St Thomas church</M>, <M k="place">Chengannur</M>.{" "}
              <M k="danger">Water is rising</M> fast, please send a boat.
            </Said>
            <Said lang="en" out note="Set aside: prayer or support">
              Praying for everyone in Assam tonight. Stay strong, God bless you all.
            </Said>
            <Said lang="hi" out note="Set aside: donation or volunteering">
              बिहार बाढ़ राहत कोष में दान करें, हर छोटी मदद मायने रखती है
            </Said>
          </div>
        </div>
      </section>

      <section className="lp-chapter" data-side="right" aria-labelledby="connect">
        <div className="lp-words">
          <h2 id="connect" className="lp-h2">
            Connect
          </h2>
          <p className="lp-copy mt-5">
            Three people write about the same family, each in a different language. They become one incident, not three rescues. If the details disagree, the reports stay apart.
          </p>
          <ul className="lp-merge mt-7 space-y-2">
            <li>
              <Said lang="en">Family of 6 trapped on the terrace near St Thomas church, Chengannur.</Said>
            </li>
            <li>
              <Said lang="ml">ചെങ്ങന്നൂരിൽ പള്ളിക്ക് സമീപം ആറ് പേർ ടെറസിൽ കുടുങ്ങിക്കിടക്കുന്നു.</Said>
            </li>
            <li>
              <Said lang="hi">चेंगन्नूर में चर्च के पास 6 लोग छत पर फंसे हैं, पानी बढ़ रहा है</Said>
            </li>
          </ul>
          <div className="lp-card mt-4 !border-[#4a6c9c] p-4">
            <div className="flex items-center gap-2.5">
              <PriorityBadge value="critical" />
              <span className="ml-auto text-[13px] font-semibold tabular-nums">RR-1001</span>
            </div>
            <p className="lp-h3 mt-2.5">Rescue needed in Chengannur</p>
            <p className="mt-1 text-[14px] text-ink2">Same place, same church, same six people. Three reports, 80 of 100 for urgency.</p>
          </div>
        </div>
      </section>

      <section className="lp-chapter" aria-labelledby="respond">
        <div className="lp-words">
          <h2 id="respond" className="lp-h2">
            Respond
          </h2>
          <p className="lp-copy mt-5">
            For each incident ReliefRadar suggests the nearest team that fits and drafts replies in English, Hindi and the local language. Then it stops and waits. A person
            approves every assignment and sends every reply.
          </p>
          <div className="lp-card mt-7 p-4 text-[15px]">
            <div className="flex items-center gap-3">
              <div>
                <p className="font-semibold">Boat Unit, Chengannur</p>
                <p className="text-[13px] text-ink2">Covers rescue, based here. Demonstration roster.</p>
              </div>
              <span className="ml-auto">
                <Chip tone="ok">
                  <Check className="size-3" aria-hidden />
                  Approved
                </Chip>
              </span>
            </div>
            <p lang="ml" className="mt-3 border-t border-sep pt-3 text-ink2">
              നിങ്ങളുടെ അഭ്യർത്ഥനയ്ക്കായി ഒരു സംഘത്തെ നിയോഗിച്ചിട്ടുണ്ട് (ചെങ്ങന്നൂർ). സുരക്ഷിതമായ ഏറ്റവും ഉയർന്ന നിലയിലേക്കോ ടെറസിലേക്കോ മാറുക.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
