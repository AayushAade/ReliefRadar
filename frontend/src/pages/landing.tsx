import "@/landing/landing.css";
import { ArrowDown } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Wordmark } from "@/components/ui/logo";
import { api } from "@/lib/api";
import { useTitle } from "@/lib/use";
import { PLACES, RESULTS } from "@/landing/results";
import { Story } from "@/landing/story";
import { TryIt } from "@/landing/try-it";

const REPO = "https://github.com/AayushAade/ReliefRadar";
const NAV = [
  ["#about", "About"],
  ["#how", "How it works"],
  ["#try", "Try it"],
  ["#results", "Results"],
  ["#safety", "Safeguards"],
] as const;

const cta = "press inline-flex h-12 items-center justify-center gap-2 rounded-[11px] px-6 text-[15px] font-semibold";

function Header() {
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const on = () => setSolid(scrollY > 24);
    on();
    addEventListener("scroll", on, { passive: true });
    return () => removeEventListener("scroll", on);
  }, []);
  return (
    <header data-solid={solid} className="lp-top fixed inset-x-0 top-0 z-40 flex h-[72px] items-center gap-3 border-b min-[900px]:gap-8 border-transparent px-[var(--side)]">
      <Link to="/" aria-label="ReliefRadar home">
        <Wordmark />
      </Link>
      <nav aria-label="Page" className="mx-auto flex gap-1 text-[15px] max-[899px]:hidden">
        {NAV.map(([to, name]) => (
          <a key={to} href={to} className="rounded-lg px-3.5 py-2 text-[#b7c4d8] hover:text-ink">
            {name}
          </a>
        ))}
      </nav>
      <Link
        to="/dashboard"
        className="press inline-flex h-10 items-center rounded-[10px] whitespace-nowrap bg-[#f3f6fc] px-4 text-[14px] font-semibold text-inverse hover:bg-white max-[899px]:ml-auto max-md:h-11"
      >
        Open dashboard
      </Link>
    </header>
  );
}

/** Says the system is running only when it has just answered. */
function Status() {
  const [up, setUp] = useState(false);
  useEffect(() => {
    api.meta().then(
      () => setUp(true),
      () => setUp(false),
    );
  }, []);
  return (
    <p className="mb-6 inline-flex h-8 items-center gap-2 rounded-full border border-line bg-panel/80 px-3.5 text-[13px] font-medium text-ink2" role="status">
      <span className={`size-2 rounded-full ${up ? "bg-live" : "bg-info"}`} />
      {up ? "Running now" : "Disaster response for India"}
    </p>
  );
}

const Hero = () => (
  <div className="lp-words !w-[min(620px,100%)]">
    <Status />
    <h1 className="lp-h1">
      From Signals
      <br />
      to <span className="text-[#5fbbff]">Safety</span>
    </h1>
    <p className="lp-copy mt-6 max-w-[46ch]">
      ReliefRadar turns scattered cries for help from any disaster, anywhere in India, into ranked, mapped rescue incidents that a coordinator can act on.
    </p>
    <div className="mt-8 flex flex-wrap gap-3">
      <Link to="/dashboard" className={`${cta} bg-[#1d6fc7] text-white hover:bg-[#2479d4]`}>
        Open the dashboard
      </Link>
      <a href="#how" className={`${cta} border border-line2 bg-panel/70 hover:bg-hover`}>
        See how it works
        <ArrowDown className="size-4" aria-hidden />
      </a>
    </div>
  </div>
);

const FEATURES = [
  [
    "Twelve languages, and a person for the rest",
    "English, Hindi and Malayalam are tested most. Tamil, Telugu, Kannada, Bengali, Assamese, Marathi, Gujarati, Odia and Punjabi use shorter word lists. A message it cannot read goes to a person, not to the bin.",
  ],
  [
    `${PLACES} places, in every state`,
    "Cities, towns and villages, matched through old names, spelling variants and word endings. When a name fits several places equally well, it asks which one.",
  ],
  ["Reports that belong together, together", "Place, landmark, head count and phone number decide a match. You can see the reasons and pull a report back out."],
  ["A score you can check", "Need, danger, people at risk, numbers, waiting time and reports add up to 100. Nothing is hidden in a model."],
  ["Teams ranked by fit and distance", "The nearest unit with the right skills comes first. The roster here is a demonstration, and says so."],
  ["Replies ready in every language", "Fixed, careful wording that you can edit, copy and send yourself."],
] as const;

const PIPELINE = [
  ["Hide", "Phone numbers, names and links are masked first."],
  ["Read", "Keyword rules in twelve languages. Gemini can assist when a key is set."],
  [
    "Filter",
    `A small model trained on ${RESULTS.trained.toLocaleString("en-IN")} real tweets from ${RESULTS.events} floods and storms. A safety rule overrides it when someone is clearly in danger.`,
  ],
  ["Place", "Matched to a gazetteer built from GeoNames. A language model never supplies coordinates."],
  ["Merge", "Evidence for and against. Doubt keeps reports apart."],
  ["Rank", "An open score out of 100."],
  ["Decide", "A person reviews, assigns and replies."],
] as const;

export default function Landing() {
  useTitle("ReliefRadar — From Signals to Safety");
  return (
    <div className="lp">
      <a href="#main" className="sr-only z-50 rounded-control bg-[#1d6fc7] px-4 py-2 font-semibold text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Skip to the content
      </a>
      <Header />
      <main id="main">
        <Story hero={<Hero />} />

        <section className="lp-section relative bg-bg" aria-labelledby="view">
          <div className="lp-wrap">
            <h2 id="view" className="lp-h2 max-w-[15ch]">
              One view, a clearer picture
            </h2>
            <p className="lp-copy mt-5 max-w-[60ch]">
              Every incident, where it is, how urgent it is and what happens next. This is the real dashboard, replaying 40 test messages from 14 states.
            </p>
            <Link to="/dashboard" className="group mt-12 block" aria-label="Open the dashboard">
              <img
                src="/img/dashboard.webp"
                width={2880}
                height={1800}
                loading="lazy"
                decoding="async"
                alt="The ReliefRadar dashboard: a satellite map of India with incidents, the most urgent incident open beside it, and the message feed, priority queue and trend below."
                className="lp-tilt h-auto w-full rounded-[14px] border border-line2 shadow-[0_60px_120px_-40px_rgb(0_0_0/0.9)]"
              />
            </Link>
          </div>
        </section>

        <section className="lp-section" id="features" aria-labelledby="features-title">
          <div className="lp-wrap grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
            <h2 id="features-title" className="lp-h2 max-w-[12ch] lg:sticky lg:top-28 lg:self-start">
              Built for the moments that matter
            </h2>
            <dl className="divide-y divide-line">
              {FEATURES.map(([name, text]) => (
                <div key={name} className="py-6 first:pt-0">
                  <dt className="lp-h3">{name}</dt>
                  <dd className="lp-copy mt-2 max-w-[56ch] !text-[16px]">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="lp-section border-y border-sep bg-side" id="try" aria-labelledby="try-title">
          <div className="lp-wrap">
            <h2 id="try-title" className="lp-h2">
              Give it a message
            </h2>
            <p className="lp-copy mt-5 mb-10 max-w-[60ch]">Write one the way you would in a hurry. Leave out real names and numbers.</p>
            <TryIt />
          </div>
        </section>

        <section className="lp-section" id="results" aria-labelledby="results-title">
          <div className="lp-wrap">
            <h2 id="results-title" className="lp-h2 max-w-[18ch]">
              What we measured, including where it falls short
            </h2>
            <div className="mt-14 grid gap-x-16 gap-y-12 lg:grid-cols-2">
              <div>
                <p className="lp-h3">Sorting real tweets</p>
                <p className="lp-copy mt-2 !text-[16px]">
                  On {RESULTS.tested.toLocaleString("en-IN")} tweets from the 2018 Kerala floods that it had not been trained on, the filter agreed with human labels{" "}
                  {Math.round(RESULTS.accuracy * 100)}% of the time. Keywords alone managed {Math.round(RESULTS.keywordAccuracy * 100)}%. Trained again without a single tweet from
                  Kerala, it still beat them, which is closer to what a new place would look like. It has only learned from floods and storms, so in other disasters it leans more on the
                  keyword rules.
                </p>
                <table className="mt-6 w-full text-[15px]">
                  <caption className="sr-only">Weighted F1 score on real tweets</caption>
                  <tbody>
                    {(
                      [
                        ["ReliefRadar's filter", RESULTS.f1, "#2F9BEA"],
                        ["Kerala left out of training", RESULTS.newPlaceF1, "#2F9BEA"],
                        ["Keywords only", RESULTS.keywordF1, "#6B7C95"],
                      ] as const
                    ).map(([name, v, color]) => (
                      <tr key={name}>
                        <th scope="row" className="w-[200px] py-2 pr-4 text-left font-normal text-ink2">
                          {name}
                        </th>
                        <td className="py-2">
                          <span className="block h-4 rounded-r-[4px]" style={{ width: `${v * 100}%`, background: color }} />
                        </td>
                        <td className="w-14 py-2 text-right font-semibold tabular-nums">{v.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-2 text-[14px] text-ink3">Weighted F1 across nine kinds of tweet. 1.00 is perfect.</p>
              </div>
              <div>
                <p className="lp-h3">Joining reports</p>
                <p className="lp-copy mt-2 !text-[16px]">
                  Our 40 test messages, from 14 states and in 12 languages, come out as the 19 incidents we expect, with every need, head count and place correct. We wrote those
                  messages ourselves and tuned against them, so this shows the system behaves as designed, not how it would do in a real disaster.
                </p>
                <p className="lp-h3 mt-10">Where it is weak</p>
                <p className="lp-copy mt-2 !text-[16px]">
                  On its own the filter finds only {Math.round(RESULTS.requestsFound * 100)} of every 100 requests for help in the tweets. That is why clear signs of distress
                  always get through, whatever it says, and why a person reviews every incident. The tweets were in English. No native speaker has checked the word lists and
                  replies in the other languages yet.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-section !pt-0" aria-labelledby="inside">
          <div className="lp-wrap">
            <h2 id="inside" className="lp-h2 max-w-[16ch]">
              What happens to a message
            </h2>
            <ol className="mt-12 grid gap-px overflow-hidden rounded-[16px] border border-line bg-line sm:grid-cols-2 lg:grid-cols-7">
              {PIPELINE.map(([name, text], i) => (
                <li key={name} className={`p-5 ${i === PIPELINE.length - 1 ? "bg-[#10304f] sm:max-lg:col-span-2" : "bg-panel"}`}>
                  <p className="text-[14px] text-ink3 tabular-nums">{i + 1}</p>
                  <p className="lp-h3 mt-1">{name}</p>
                  <p className="mt-2 text-[14px] leading-relaxed text-ink2">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="lp-section border-t border-sep bg-side" id="safety" aria-labelledby="safety-title">
          <div className="lp-wrap grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
            <h2 id="safety-title" className="lp-h2 max-w-[12ch]">
              What it will never do
            </h2>
            <ul className="lp-copy grid gap-x-12 gap-y-8 sm:grid-cols-2">
              {(
                [
                  ["Contact anyone", "It never messages a survivor or a team. A person copies the reply and sends it."],
                  ["Close a case by itself", "“We are safe now” raises a flag. Someone confirms before the incident closes."],
                  ["Hide its doubt", "A town-level guess is drawn as a circle, not a point. A name shared by many places stays off the map until someone says which."],
                  ["Show a phone number", "Numbers and names are masked before a message is stored, shown or sent to an AI service."],
                ] as const
              ).map(([name, text]) => (
                <li key={name}>
                  <p className="lp-h3 text-ink">{name}</p>
                  <p className="mt-2 !text-[16px]">{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="lp-close" aria-labelledby="open">
          <picture>
            <source media="(max-width: 700px)" srcSet="/img/rescue-tall.webp" width={980} height={1200} />
            <img
              src="/img/rescue.webp"
              alt="Illustration: at dusk, a rescue boat shines its light on four people waiting on the roof of a flooded house."
              width={2560}
              height={1280}
              loading="lazy"
              decoding="async"
            />
          </picture>
          <div className="relative">
            <h2 id="open" className="lp-h2 mx-auto max-w-[17ch]">
              Turn scattered signals into coordinated action
            </h2>
            <Link to="/dashboard" className={`${cta} mt-9 bg-[#1d6fc7] text-white hover:bg-[#2479d4]`}>
              Open the dashboard
            </Link>
          </div>
          <p className="relative mt-auto text-[14px] text-[#c4d8f2]">A prototype, not an emergency service. In an emergency in India, call 112.</p>
        </section>
      </main>

      <footer className="border-t border-sep px-[var(--side)] py-14 text-[14px] text-ink2">
        <div className="lp-wrap flex flex-wrap items-start gap-x-16 gap-y-8">
          <div className="max-w-[34ch]">
            <Wordmark />
            <p className="mt-3">Made by Aayush Aade for ForgeHacks, December 2026.</p>
            <a href={REPO} className="mt-2 inline-block text-[#8ccbff] underline-offset-4 hover:underline">
              Source code on GitHub
            </a>
          </div>
          <p className="max-w-[72ch] flex-1 leading-relaxed text-ink3">
            Built on open data:{" "}
            <a href="https://crisisnlp.qcri.org/humaid_dataset" className="underline underline-offset-2">
              HumAID
            </a>{" "}
            tweets by QCRI (CC BY-NC-SA 4.0), place names from{" "}
            <a href="https://www.geonames.org" className="underline underline-offset-2">
              GeoNames
            </a>{" "}
            (CC BY 4.0) and{" "}
            <a href="https://www.wikidata.org" className="underline underline-offset-2">
              Wikidata
            </a>
            , state and district borders from{" "}
            <a href="https://www.geoboundaries.org" className="underline underline-offset-2">
              geoBoundaries
            </a>
            , elevation from Mapzen terrain tiles (SRTM), maps by{" "}
            <a href="https://carto.com/attributions" className="underline underline-offset-2">
              CARTO
            </a>{" "}
            with data from{" "}
            <a href="https://www.openstreetmap.org/copyright" className="underline underline-offset-2">
              OpenStreetMap
            </a>{" "}
            contributors, and{" "}
            <a href="https://cloudless.eox.at" className="underline underline-offset-2">
              EOxCloudless
            </a>{" "}
            imagery by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2020, CC BY-NC-SA 4.0). The flooded street above is a 3D illustration, not a real place.
          </p>
        </div>
      </footer>
    </div>
  );
}
