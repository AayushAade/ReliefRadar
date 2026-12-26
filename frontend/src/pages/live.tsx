import { ArrowDownUp, ArrowUp, Inbox, MessageSquarePlus, Search, SearchX } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { FeedRow, MARK_NAME, MessageText, Outcome } from "@/components/feed/message";
import { Button, Chip, cx, Dialog, Empty, LanguageTag, Panel, PriorityBadge, Segmented } from "@/components/ui";
import { VirtualList } from "@/components/ui/virtual";
import { because, clock, day, headline, LANGUAGE, list, NEED, number, outcome, located, people, place, READER } from "@/lib/format";
import { useBoard } from "@/lib/store";
import type { Language, Message } from "@/lib/types";
import { useMedia, useMessages, useTitle } from "@/lib/use";

type Shown = "all" | "kept" | "filtered";

const SOURCE = { test: "Written for testing", humaid: "Public tweet, HumAID dataset", report: "Public report form", webhook: "Connected source" };

function Fact({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[116px_1fr] gap-3 py-2 text-[13px]">
      <dt className="text-ink2">{name}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function Detail({ message }: { message: Message }) {
  const incident = useBoard((s) => s.incidents.find((i) => i.id === message.incident_id));
  const x = message.extraction;
  const d = message.decision;
  const kinds = [...new Set((x?.spans ?? []).map((s) => (s.kind === "landmark" ? "place" : s.kind)))] as (keyof typeof MARK_NAME)[];
  return (
    <div className="scroll h-full px-5 py-4">
      <div className="flex flex-wrap items-center gap-2">
        <LanguageTag value={message.language} />
        <span className="font-medium">
          {LANGUAGE[message.language].name}
          {message.romanised && " in Latin letters"}
        </span>
        <Outcome message={message} className="ml-auto" />
      </div>
      <blockquote className="mt-3 rounded-card border border-line bg-panel2 p-4 text-[15px] leading-relaxed">
        <MessageText message={message} />
      </blockquote>
      {kinds.length > 0 && <p className="mt-2 text-xs text-ink3">Underlined words are what the reader relied on: {list(kinds.map((k) => MARK_NAME[k].toLowerCase()))}.</p>}

      <h3 className="mt-5 text-[13px] font-semibold">
        Why it was {message.status === "filtered" ? "filtered out" : message.status === "duplicate" ? "counted as a repeat" : "kept"}
      </h3>
      <dl className="mt-1 divide-y divide-sep">
        <Fact name="Reason">{outcome(message)}</Fact>
        {d && (
          <Fact name="Decided by">
            {READER[d.method]}
            {d.confidence !== null && d.method !== "rules" && d.method !== "safety_rule" && <span className="text-ink2">, {Math.round(d.confidence * 100)}% confident</span>}
          </Fact>
        )}
        {message.note && <Fact name="Note">{message.note}</Fact>}
        <Fact name="Source">{SOURCE[message.source]}</Fact>
        <Fact name="Received">
          {day(message.at)}, {clock(message.at)} IST
        </Fact>
      </dl>

      {x && message.status !== "filtered" && (
        <>
          <h3 className="mt-5 text-[13px] font-semibold">What was read from it</h3>
          <dl className="mt-1 divide-y divide-sep">
            <Fact name="Need">{x.needs.length ? list(x.needs.map((n) => NEED[n])) : "Not stated"}</Fact>
            <Fact name="People">{people(x)}</Fact>
            <Fact name="Place">
              {place(x.location)}
              <span className="block text-xs text-ink2">{located(x.location)}</span>
            </Fact>
            {x.landmark && <Fact name="Landmark">{x.landmark}</Fact>}
            {(x.danger.length > 0 || x.vulnerable.length > 0) && (
              <Fact name="Risk">
                <span className="flex flex-wrap gap-1.5">
                  {[...x.danger, ...x.vulnerable].map((r) => (
                    <Chip key={r} tone="warn">
                      {r}
                    </Chip>
                  ))}
                </span>
              </Fact>
            )}
            <Fact name="Contact">{x.has_contact ? "A phone number was given and is hidden here" : "None given"}</Fact>
            <Fact name="Read by">{READER[x.method]}</Fact>
          </dl>
        </>
      )}

      {incident && (
        <Link
          to={`/dashboard/incidents?open=${incident.id}`}
          className="press mt-5 flex items-center gap-3 rounded-card border border-line bg-panel2 p-3 hover:border-line2 hover:bg-hover"
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{headline(incident)}</span>
            <span className="block text-xs text-ink2">
              {incident.id}
              {message.match_reasons.length > 0 && `. Joined because: ${because(message.match_reasons)}`}
            </span>
          </span>
          <PriorityBadge value={incident.priority} />
        </Link>
      )}
    </div>
  );
}

function AddMessage({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: (m: Message) => void }) {
  const add = useBoard((s) => s.addMessage);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const examples: [Language, string][] = [
    ["en", "Water is entering our house near the temple in Majuli, 5 people with a baby, send boat"],
    ["hi", "दरभंगा में दादी को दवा चाहिए, सड़क बंद है"],
    ["ta", "வேளச்சேரியில் 8 பேர் மொட்டை மாடியில் சிக்கியுள்ளோம், தண்ணீர் ஏறுகிறது"],
  ];
  return (
    <Dialog open={open} onClose={onClose} title="Add a message">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const m = await add(text.trim());
          setBusy(false);
          if (!m) return;
          setText("");
          onAdded(m);
          onClose();
        }}
      >
        <label htmlFor="new-message" className="mb-1.5 block text-xs text-ink2">
          Paste a message in any Indian language. Phone numbers are hidden before anything is stored.
        </label>
        <textarea id="new-message" autoFocus required minLength={3} maxLength={1200} rows={4} value={text} onChange={(e) => setText(e.target.value)} className="field text-sm" />
        <p className="mt-3 mb-1.5 text-xs text-ink2">Or try one of these</p>
        <div className="space-y-1.5">
          {examples.map(([l, x]) => (
            <button
              key={x}
              type="button"
              lang={l}
              onClick={() => setText(x)}
              className="block w-full truncate rounded-lg border border-line bg-panel2 px-3 py-2 text-left text-xs hover:border-line2"
            >
              {x}
            </button>
          ))}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button size="lg" onClick={onClose}>
            Cancel
          </Button>
          <Button size="lg" look="primary" type="submit" busy={busy} disabled={text.trim().length < 3}>
            Add message
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export default function Live() {
  useTitle("Live Intelligence, ReliefRadar");
  const messages = useMessages();
  const now = useBoard((s) => s.replay.clock);
  const seen = useBoard((s) => s.seen);
  const total = useBoard((s) => s.messages.length);
  const markSeen = useBoard((s) => s.markSeen);
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState("");
  const [shown, setShown] = useState<Shown>("all");
  const [language, setLanguage] = useState("");
  const [oldest, setOldest] = useState(false);
  const [atTop, setAtTop] = useState(true);
  const [jump, setJump] = useState(0);
  const [adding, setAdding] = useState(false);
  const wide = useMedia("(min-width: 1024px)");

  const rows = useMemo(() => {
    const words = q.trim().toLowerCase();
    const hit = messages.filter(
      (m) =>
        (shown === "all" || (shown === "filtered") === (m.status === "filtered" || m.status === "failed")) &&
        (!language || m.language === language) &&
        (!words ||
          m.text.toLowerCase().includes(words) ||
          m.incident_id?.toLowerCase().includes(words) ||
          m.extraction?.location.name?.toLowerCase().includes(words) ||
          outcome(m).toLowerCase().includes(words)),
    );
    return oldest ? hit.reverse() : hit;
  }, [messages, q, shown, language, oldest]);

  const openId = params.get("message");
  const picked = messages.find((m) => m.id === openId) ?? null;
  const detail = picked ?? (wide ? (rows[0] ?? null) : null);
  const open = (m: Message | null) => setParams(m ? { message: m.id } : {}, { replace: true });
  const fresh = Math.max(0, total - seen);
  useEffect(() => {
    if (atTop && !oldest) markSeen();
  }, [atTop, oldest, total, markSeen]);
  const spoken = (Object.keys(LANGUAGE) as Language[]).filter((l) => l === language || messages.some((m) => m.language === l));
  const kept = messages.filter((m) => m.status !== "filtered" && m.status !== "failed").length;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 lg:h-[calc(100dvh-80px)] lg:flex-none">
      <header className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-2xl font-[650] tracking-[-0.02em]">Live Intelligence</h1>
          <p className="text-ink2">
            {number(messages.length)} messages read, {number(kept)} ask for help
          </p>
        </div>
        <Button look="primary" icon={MessageSquarePlus} className="max-md:h-11" onClick={() => setAdding(true)}>
          Add a message
        </Button>
      </header>
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[200px] flex-1 max-md:basis-full md:max-w-[360px]">
          <span className="sr-only">Search messages</span>
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-ink3 max-md:top-3.5" aria-hidden />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search words, places or incident numbers" className="field pl-9 max-md:h-11" />
        </label>
        <Segmented
          label="Show"
          value={shown}
          onChange={setShown}
          options={[
            { value: "all", label: "All" },
            { value: "kept", label: "Asks for help" },
            { value: "filtered", label: "Filtered out" },
          ]}
        />
        <label>
          <span className="sr-only">Language</span>
          <select value={language} onChange={(e) => setLanguage(e.target.value)} className="field w-auto pr-2 max-md:h-11">
            <option value="">All languages</option>
            {spoken.map((l) => (
              <option key={l} value={l}>
                {LANGUAGE[l].name}
              </option>
            ))}
          </select>
        </label>
        <Button icon={ArrowDownUp} className="max-md:h-11" onClick={() => setOldest((v) => !v)}>
          {oldest ? "Oldest first" : "Newest first"}
        </Button>
      </div>
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(380px,42%)]">
        <Panel label="Messages" className="relative overflow-hidden" bodyClass="h-full">
          {fresh > 0 && !atTop && !oldest && (
            <button
              type="button"
              onClick={() => setJump((n) => n + 1)}
              className="arrive press absolute top-3 left-1/2 z-10 flex h-9 -translate-x-1/2 items-center gap-1.5 rounded-full bg-[#1d6fc7] px-4 text-xs font-semibold text-white shadow-lg"
            >
              <ArrowUp className="size-3.5" aria-hidden />
              {number(fresh)} new {fresh === 1 ? "message" : "messages"}
            </button>
          )}
          {rows.length ? (
            <VirtualList
              items={rows}
              row={72}
              id={(m) => m.id}
              label="Messages"
              className="h-full max-lg:h-[calc(100dvh-320px)] max-lg:min-h-[360px]"
              onTop={setAtTop}
              jump={jump}
              render={(m) => <FeedRow tall message={m} now={now} active={wide && m.id === detail?.id} onOpen={open} />}
            />
          ) : messages.length ? (
            <Empty icon={SearchX} title="No messages match" className="min-h-60">
              <Button
                size="sm"
                className="mt-3"
                onClick={() => {
                  setQ("");
                  setShown("all");
                  setLanguage("");
                }}
              >
                Clear search and filters
              </Button>
            </Empty>
          ) : (
            <Empty icon={Inbox} title="No incoming messages yet." className="min-h-60">
              Press play in the replay controls, or add a message.
            </Empty>
          )}
        </Panel>
        {wide && (
          <Panel label="Message details" className="overflow-hidden">
            {detail ? (
              <Detail key={detail.id} message={detail} />
            ) : (
              <Empty icon={Inbox} title="Nothing selected">
                Pick a message to see how it was read.
              </Empty>
            )}
          </Panel>
        )}
      </div>
      {!wide && (
        <Dialog open={!!picked} onClose={() => open(null)} title="Message" className={cx("bottom-0")}>
          {picked && (
            <div className="-mx-5 -mb-5">
              <Detail message={picked} />
            </div>
          )}
        </Dialog>
      )}
      <AddMessage
        open={adding}
        onClose={() => setAdding(false)}
        onAdded={(m) => {
          setQ("");
          setShown("all");
          setLanguage("");
          open(m);
        }}
      />
    </div>
  );
}
