import { FlaskConical, Funnel, Globe, HandHelping, MapPinned, Timer } from "lucide-react";
import { useMemo, useState } from "react";
import { Bars, Trend } from "@/components/charts";
import { cx, Empty, Panel } from "@/components/ui";
import { DATASET, LANGUAGE, NEED, number, outcome, READER } from "@/lib/format";
import { buckets } from "@/lib/history";
import { useBoard } from "@/lib/store";
import type { Evaluation, Language, Need, Reader } from "@/lib/types";
import { useIncidents, useMessages, useTitle } from "@/lib/use";

const LABEL: Record<string, [string, string]> = {
  caution_and_advice: ["Advice or warning", "Advice"],
  displaced_people_and_evacuations: ["People displaced", "Displaced"],
  infrastructure_and_utility_damage: ["Damage to roads or power", "Damage"],
  injured_or_dead_people: ["Injuries or deaths", "Injuries"],
  not_humanitarian: ["Unrelated", "Unrelated"],
  other_relevant_information: ["Other news", "News"],
  requests_or_urgent_needs: ["Asks for help", "Help"],
  rescue_volunteering_or_donation_effort: ["Donating or volunteering", "Donating"],
  sympathy_and_support: ["Prayer or support", "Support"],
};
const tally = <T extends string>(rows: T[]) => {
  const m = new Map<T, number>();
  for (const r of rows) m.set(r, (m.get(r) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]);
};

function Matrix({ e }: { e: Evaluation }) {
  const [hot, setHot] = useState<[number, number] | null>(null);
  const totals = e.confusion.map((r) => r.reduce((a, b) => a + b, 0));
  const name = (i: number) => LABEL[e.classes[i]!.label]![0];
  return (
    <div>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Confusion matrix">
        <table className="w-full min-w-[640px] table-fixed border-separate border-spacing-0.5 text-center text-xs tabular-nums" onPointerLeave={() => setHot(null)}>
          <caption className="sr-only">Confusion matrix. Rows are what people labelled each tweet, columns are what the filter said.</caption>
          <thead>
            <tr>
              <td className="w-[168px]" />
              {e.classes.map((c, i) => (
                <th key={c.label} scope="col" className={cx("pb-1.5 align-bottom text-[11px] font-normal", hot?.[1] === i ? "text-ink" : "text-ink2")}>
                  {LABEL[c.label]![1]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {e.confusion.map((row, r) => (
              <tr key={r}>
                <th scope="row" className={cx("truncate pr-2 text-right font-normal", hot?.[0] === r ? "text-ink" : "text-ink2")}>
                  {name(r)}
                </th>
                {row.map((v, c) => {
                  const share = v / Math.max(1, totals[r]!);
                  return (
                    <td
                      key={c}
                      onPointerEnter={() => setHot([r, c])}
                      className={cx("h-8 rounded-[4px]", r === c && "font-semibold", v === 0 && "text-ink3", hot?.[0] === r && hot[1] === c && "outline-2 outline-focus")}
                      style={{ background: v ? `color-mix(in oklab, #3d9be9 ${Math.round(8 + share * 82)}%, #131f32)` : "#131f32", color: share > 0.75 ? "#07111f" : undefined }}
                    >
                      {v}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 min-h-9 text-xs text-ink2" aria-live="polite">
        {hot
          ? `${number(e.confusion[hot[0]]![hot[1]]!)} of ${number(totals[hot[0]]!)} tweets that people labelled "${name(hot[0])}" were read as "${name(hot[1])}".`
          : "Rows are what people labelled each tweet. Columns are what the filter said. The brighter the diagonal, the better."}
      </p>
    </div>
  );
}

function Quality({ e }: { e: Evaluation }) {
  const help = e.classes.find((c) => c.label === "requests_or_urgent_needs")!;
  return (
    <section aria-labelledby="quality" className="space-y-3">
      <header className="pt-4">
        <h2 id="quality" className="text-lg font-[650] tracking-[-0.01em]">
          How good is the filter?
        </h2>
        <p className="max-w-[80ch] text-ink2">
          Measured on {number(e.test_size)} real tweets from the 2018 Kerala floods that it was not trained on, the one Indian flood in the dataset it learned from. These numbers
          come from that test and do not change with the board above.
        </p>
      </header>
      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)]">
        <Panel title="Test result" icon={FlaskConical} bodyClass="px-4 pb-4">
          <table className="w-full text-[13px]">
            <thead className="text-xs text-ink2">
              <tr>
                <th scope="col" className="py-1.5 text-left font-normal">
                  Across all nine kinds of tweet
                </th>
                <th scope="col" className="w-20 text-right font-normal">
                  Filter
                </th>
                <th scope="col" className="w-24 text-right font-normal">
                  Keywords only
                </th>
              </tr>
            </thead>
            <tbody className="tabular-nums [&_td]:border-t [&_td]:border-sep [&_td]:py-2 [&_td]:text-right [&_th]:border-t [&_th]:border-sep [&_th]:text-left [&_th]:font-normal">
              <tr>
                <th scope="row">F1, weighted by how common each kind is</th>
                <td className="text-base font-bold">{e.weighted_f1.toFixed(2)}</td>
                <td className="text-ink2">{e.baseline_weighted_f1.toFixed(2)}</td>
              </tr>
              <tr>
                <th scope="row">Labelled the same as people did</th>
                <td className="text-base font-bold">{Math.round(e.accuracy * 100)}%</td>
                <td className="text-ink2">{Math.round(e.baseline_accuracy * 100)}%</td>
              </tr>
              <tr>
                <th scope="row">F1, every kind counted equally</th>
                <td className="text-base font-bold">{e.macro_f1.toFixed(2)}</td>
                <td className="text-ink3">not measured</td>
              </tr>
            </tbody>
          </table>
          <div className="mt-4 rounded-card bg-panel2 p-3.5 text-xs leading-relaxed text-ink2">
            <p className="mb-1 font-semibold text-ink">What this means for calls for help</p>
            <p>
              On its own the filter finds {Math.round(help.recall * 100)} of every 100 requests, and {Math.round(help.precision * 100)} of every 100 it flags are requests. That is
              not safe enough alone, so a separate rule keeps any message with clear signs of distress, whatever the filter says. A person reviews every incident.
            </p>
          </div>
        </Panel>
        <Panel title="Kind by kind" icon={Funnel} bodyClass="px-4 pb-4">
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Results for each kind of tweet">
            <table className="w-full min-w-[480px] text-xs tabular-nums">
              <thead className="text-ink2">
                <tr className="[&>th]:py-1.5 [&>th]:font-normal">
                  <th scope="col" className="text-left">
                    Kind of tweet
                  </th>
                  <th scope="col" className="w-[72px] text-right">
                    Precision
                  </th>
                  <th scope="col" className="w-[72px] text-right">
                    Recall
                  </th>
                  <th scope="col" className="w-[36%] pl-6 text-left">
                    F1
                  </th>
                  <th scope="col" className="w-14 text-right">
                    Tweets
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...e.classes]
                  .sort((a, b) => b.count - a.count)
                  .map((c) => (
                    <tr key={c.label} className="hover:bg-hover/50 [&>*]:border-t [&>*]:border-sep [&>*]:py-[7px]">
                      <th scope="row" className={cx("text-left font-normal", c.label === help.label && "font-semibold")}>
                        {LABEL[c.label]![0]}
                      </th>
                      <td className="text-right">{c.precision.toFixed(2)}</td>
                      <td className="text-right">{c.recall.toFixed(2)}</td>
                      <td className="pl-6">
                        <span className="flex items-center gap-2">
                          <span className="h-2 flex-1">
                            <span className="block h-full rounded-r-[4px] bg-[#2F9BEA]" style={{ width: `${c.f1 * 100}%` }} />
                          </span>
                          <span className="w-8 text-right font-semibold">{c.f1.toFixed(2)}</span>
                        </span>
                      </td>
                      <td className="text-right text-ink2">{number(c.count)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
      <Panel title="Does it work somewhere new?" icon={MapPinned} bodyClass="px-4 pb-4">
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Results on places left out of training">
          <table className="w-full min-w-[560px] text-[13px]">
            <thead className="text-xs text-ink2">
              <tr className="[&>th]:py-1.5 [&>th]:font-normal">
                <th scope="col" className="text-left">
                  What the filter had seen before the test
                </th>
                <th scope="col" className="w-20 text-right">
                  Tweets
                </th>
                <th scope="col" className="w-28 text-right">
                  Weighted F1
                </th>
                <th scope="col" className="w-36 text-right">
                  Requests found
                </th>
              </tr>
            </thead>
            <tbody className="tabular-nums [&_td]:border-t [&_td]:border-sep [&_td]:py-2 [&_td]:text-right [&_th]:border-t [&_th]:border-sep [&_th]:py-2 [&_th]:text-left [&_th]:font-normal">
              {[
                { name: "Kerala 2018, with other Kerala tweets in training", n: e.test_size, f1: e.weighted_f1, recall: help.recall },
                { name: "Kerala 2018, with Kerala left out of training", n: e.new_place.size, f1: e.new_place.weighted_f1, recall: e.new_place.request_recall },
                { name: "Sri Lanka 2017, never used in training", n: e.new_country.size, f1: e.new_country.weighted_f1, recall: e.new_country.request_recall },
              ].map((r) => (
                <tr key={r.name}>
                  <th scope="row">{r.name}</th>
                  <td className="text-ink2">{number(r.n)}</td>
                  <td className="font-bold">{r.f1.toFixed(2)}</td>
                  <td>{Math.round(r.recall * 100)} of 100</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 max-w-[90ch] text-xs text-ink2">
          Place names are hidden from the filter, so it learns how people ask for help and not where. It is still weaker away from the floods it learned from, and it has only been
          tested in English. Messages in other languages are read by keyword or passed to a person.
        </p>
      </Panel>
      <Panel title="Where it gets confused" icon={FlaskConical} bodyClass="px-4 pb-4">
        <Matrix e={e} />
      </Panel>
      <p className="max-w-[90ch] text-xs text-ink3">
        Trained {e.trained} on {number(e.train_size)} tweets from {e.events} floods and storms in HumAID, a public research dataset by QCRI. Weakest where examples are few, such as
        people displaced.
      </p>
    </section>
  );
}

export default function Analytics() {
  useTitle("Analytics, ReliefRadar");
  const messages = useMessages();
  const incidents = useIncidents();
  const meta = useBoard((s) => s.meta);
  const { dataset, start, clock } = useBoard((s) => s.replay);
  const from = dataset === "live" ? (messages.at(-1)?.at ?? clock - 3600) : start;
  const trend = useMemo(() => buckets(messages, from, Math.max(clock, from + 600), 18), [messages, from, clock]);
  const dropped = tally(messages.filter((m) => m.status === "filtered").map(outcome));
  const needs = tally(incidents.flatMap((i) => i.needs) as Need[]);
  const region = useBoard((s) => s.region);
  const places = tally(incidents.map((i) => (region ? i.location.district : i.location.state) ?? (region ? "District unknown" : "Place unknown")));
  const more = Math.max(0, places.length - 12);
  const languages = tally(messages.map((m) => m.language) as Language[]);
  const readers = tally(messages.flatMap((m) => (m.decision ? [m.decision.method] : [])) as Reader[]);
  return (
    <div className="space-y-3">
      <header>
        <h1 className="text-2xl font-[650] tracking-[-0.02em]">Analytics</h1>
        <p className="text-ink2">
          This board: {DATASET[dataset].name.toLowerCase()}. {DATASET[dataset].note}
        </p>
      </header>
      {messages.length ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <Panel title="Messages over time" icon={Timer} className="md:col-span-2" bodyClass="px-4 pb-4">
            <Trend data={trend} height={180} days={clock - from > 100_000} />
          </Panel>
          <Panel title="Why messages were filtered" icon={Funnel} bodyClass="px-4 pb-4">
            {dropped.length ? (
              <Bars rows={dropped.map(([label, value]) => ({ label, value }))} color="#7387A3" />
            ) : (
              <p className="text-xs text-ink2">Nothing has been filtered out yet.</p>
            )}
          </Panel>
          <Panel title="What people need" icon={HandHelping} bodyClass="px-4 pb-4">
            <Bars rows={needs.map(([n, value]) => ({ label: NEED[n], value }))} />
            <p className="mt-2 text-xs text-ink3">Incidents asking for each. One incident can ask for several.</p>
          </Panel>
          <Panel title="Where" icon={MapPinned} bodyClass="px-4 pb-4">
            <Bars rows={places.slice(0, 12).map(([label, value]) => ({ label, value }))} />
            <p className="mt-2 text-xs text-ink3">
              Incidents in each {region ? "district" : "state"}
              {more > 0 && `, and ${more} more with fewer`}.
            </p>
          </Panel>
          <Panel title="Languages and readers" icon={Globe} bodyClass="px-4 pb-4 space-y-4">
            <Bars rows={languages.map(([l, value]) => ({ label: LANGUAGE[l].name, value }))} />
            <div>
              <p className="mb-1 text-xs text-ink3">What decided to keep or filter each message</p>
              <Bars rows={readers.map(([r, value]) => ({ label: READER[r], value }))} />
            </div>
          </Panel>
        </div>
      ) : (
        <Panel className="h-64">
          <Empty icon={Timer} title="No incoming messages yet.">
            Figures for this board appear once messages arrive.
          </Empty>
        </Panel>
      )}
      {meta?.evaluation && <Quality e={meta.evaluation} />}
    </div>
  );
}
