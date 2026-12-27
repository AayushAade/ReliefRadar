import { ArrowRight, LoaderCircle } from "lucide-react";
import { useRef, useState } from "react";
import { MessageText } from "@/components/feed/message";
import { Button, PriorityBadge } from "@/components/ui";
import { api } from "@/lib/api";
import { LANGUAGE, list, located, NEED, outcome, people, place } from "@/lib/format";
import type { Incident, Message } from "@/lib/types";

const SAMPLES: { lang: string; text: string }[] = [
  { lang: "en", text: "Water is entering our house near the temple in Majuli. 5 of us with a baby, please send a boat" },
  { lang: "hi", text: "दरभंगा में दादी को दवा चाहिए, सड़क बंद है" },
  { lang: "ta", text: "வேளச்சேரியில் 8 பேர் மொட்டை மாடியில் சிக்கியுள்ளோம், தண்ணீர் ஏறுகிறது" },
  { lang: "bn", text: "ঘাটালে আমরা ৬ জন ছাদে আটকে আছি, জল বাড়ছে, নৌকা পাঠান" },
  { lang: "en", text: "Fire in our house in Rampur, 3 people trapped, please send help" },
  { lang: "en", text: "Praying for all our brothers and sisters in Assam" },
];

/** Sends the visitor's own message through the real pipeline, on a board of their own. */
export function TryIt() {
  const [text, setText] = useState(SAMPLES[0]!.text);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [read, setRead] = useState<{ message: Message; incident: Incident | null } | null>(null);
  const board = useRef<string | null>(null);
  const x = read?.message.extraction;

  const send = async () => {
    setBusy(true);
    setProblem(null);
    try {
      board.current ??= (await api.create("live")).id;
      setRead(await api.addMessage(board.current, text.trim()));
    } catch (e) {
      board.current = null;
      setProblem((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2 lg:gap-10">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <label htmlFor="try" className="mb-2 block text-[15px] font-medium">
          A message, in English or any major Indian language
        </label>
        <textarea
          id="try"
          rows={4}
          minLength={3}
          maxLength={1200}
          required
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="field !rounded-[14px] !p-4 !text-[17px] !leading-relaxed"
        />
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Examples">
          {["English", "हिन्दी", "தமிழ்", "বাংলা", "A shared name", "Not a plea"].map((name, i) => (
            <button
              key={name}
              type="button"
              onClick={() => setText(SAMPLES[i]!.text)}
              aria-pressed={text === SAMPLES[i]!.text}
              className="press h-10 rounded-full border border-line bg-panel px-4 text-[14px] text-ink2 hover:border-line2 hover:text-ink aria-pressed:border-[#3d86cf] aria-pressed:text-ink"
            >
              {name}
            </button>
          ))}
        </div>
        <Button type="submit" look="primary" size="lg" busy={busy} disabled={text.trim().length < 3} className="mt-6 !h-12 !px-6 !text-[15px]">
          Read this message
        </Button>
        {problem && (
          <p role="alert" className="mt-4 text-[15px] text-[#ffb3b8]">
            {problem}
          </p>
        )}
      </form>

      <div aria-live="polite" className="panel min-h-[300px] p-6">
        {busy && !read ? (
          <p className="flex items-center gap-3 text-ink2">
            <LoaderCircle className="size-5 motion-safe:animate-spin" aria-hidden /> Reading. The first message can take a few seconds while the server wakes.
          </p>
        ) : !read || !x ? (
          <p className="max-w-[36ch] text-ink2">
            What ReliefRadar finds in your message appears here. It is read by the same system that runs the dashboard, on a board only you can see.
          </p>
        ) : (
          <div key={read.message.id} className="arrive">
            <p className="text-[17px] leading-relaxed">
              <MessageText message={read.message} />
            </p>
            {read.message.status === "filtered" ? (
              <p className="mt-5 border-t border-sep pt-5 text-[15px]">
                <b className="font-semibold">Set aside.</b> <span className="text-ink2">Reason: {outcome(read.message).toLowerCase()}.</span>
              </p>
            ) : (
              <>
                <dl className="mt-5 grid grid-cols-[96px_1fr] gap-x-4 gap-y-2.5 border-t border-sep pt-5 text-[15px]">
                  <dt className="text-ink3">Language</dt>
                  <dd>
                    {LANGUAGE[read.message.language].name}
                    {read.message.romanised && " in Latin letters"}
                  </dd>
                  <dt className="text-ink3">Need</dt>
                  <dd>{x.needs.length ? list(x.needs.map((n) => NEED[n])) : "Not stated"}</dd>
                  <dt className="text-ink3">People</dt>
                  <dd>
                    {people(x)}
                    {x.vulnerable.length > 0 && <span className="text-ink2">, including {list(x.vulnerable).toLowerCase()}</span>}
                  </dd>
                  <dt className="text-ink3">Place</dt>
                  <dd>
                    {place(x.location)}
                    {x.location.unsure && <span className="block text-[14px] text-ink2">{located(x.location)}.</span>}
                  </dd>
                </dl>
                {read.incident && (
                  <div className="mt-5 flex items-center gap-3 rounded-card border border-line bg-panel2 p-3.5">
                    <PriorityBadge value={read.incident.priority} />
                    <span className="text-[14px] text-ink2">
                      {read.incident.score} of 100 for urgency{read.incident.reports > 1 && `, joined with ${read.incident.reports - 1} earlier`}
                    </span>
                    <ArrowRight className="ml-auto size-4 text-ink3" aria-hidden />
                    <span className="text-[14px] font-semibold tabular-nums">{read.incident.id}</span>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
