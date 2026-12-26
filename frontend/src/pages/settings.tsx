import { BrainCircuit, Check, Copy, Database, Link2, MapPinned, RotateCcw, ShieldCheck, UserRound, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { encode } from "uqr";
import { Button, Chip, cx, Dialog, Panel, useCopy } from "@/components/ui";
import { DATASET, number } from "@/lib/format";
import { useBoard } from "@/lib/store";
import type { Dataset } from "@/lib/types";
import { useTitle } from "@/lib/use";

function QR({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const { data, size } = encode(text, { border: 2 });
    return { size, path: data.flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x} ${y}h1v1h-1z`] : []))).join("") };
  }, [text]);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="size-36 shrink-0 rounded-lg bg-white" role="img" aria-label="QR code for the report form">
      <path d={path} fill="#07111f" />
    </svg>
  );
}

function Block({ icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <Panel icon={icon} title={title} bodyClass="px-4 pb-5">
      {children}
    </Panel>
  );
}

export default function Settings() {
  useTitle("Settings, ReliefRadar");
  const operator = useBoard((s) => s.operator);
  const setOperator = useBoard((s) => s.setOperator);
  const toast = useBoard((s) => s.toast);
  const dataset = useBoard((s) => s.replay.dataset);
  const code = useBoard((s) => s.code);
  const meta = useBoard((s) => s.meta);
  const control = useBoard((s) => s.control);
  const busy = useBoard((s) => s.busy);
  const worked = useBoard((s) => s.incidents.some((i) => i.activity.some((a) => a.actor !== "ReliefRadar")));
  const focus = useBoard((s) => s.focus);
  const setFocus = useBoard((s) => s.setFocus);
  const { copied, copy } = useCopy();
  const [name, setName] = useState(operator);
  const [next, setNext] = useState<Dataset | null>(null);
  useEffect(() => setName(operator), [operator]);
  const link = `${location.origin}/report/${code}`;

  const load = async (d: Dataset) => {
    setNext(null);
    if (!(await control("load", { dataset: d }))) return;
    toast("ok", `${DATASET[d].name} loaded`);
    if (d !== "live") void control("play");
  };

  return (
    <div className="max-w-[1100px] space-y-3">
      <h1 className="text-2xl font-[650] tracking-[-0.02em]">Settings</h1>
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <div className="grid gap-3">
          <Block icon={Database} title="What this board shows">
            <div role="radiogroup" aria-label="Message source" className="space-y-2">
              {(["test", "humaid", "live"] as const).map((d) => {
                const on = d === dataset;
                const missing = meta && !meta.datasets[d];
                return (
                  <button
                    key={d}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    disabled={!!busy || !!missing}
                    onClick={() => !on && (worked ? setNext(d) : void load(d))}
                    className={cx(
                      "press flex w-full items-start gap-3 rounded-card border p-3 text-left disabled:opacity-60",
                      on ? "border-[#3d86cf] bg-[#142c49]" : "border-line bg-panel2 enabled:hover:border-line2",
                    )}
                  >
                    <span className={cx("mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border", on ? "border-[#4ea8ff] bg-[#4ea8ff] text-inverse" : "border-line2")}>
                      {on && <Check className="size-3" strokeWidth={3.5} aria-hidden />}
                    </span>
                    <span>
                      <span className="block font-medium">{DATASET[d].name}</span>
                      <span className="block text-xs text-ink2">
                        {missing ? "Not on this server. The research licence does not let us publish the tweets, so each installation downloads them." : DATASET[d].note}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-ink3">This board is yours alone. Other visitors get their own, and what you do here does not affect them.</p>
          </Block>
          <Block icon={MapPinned} title="Area this board covers">
            <label>
              <span className="sr-only">State this board covers</span>
              <select
                value={focus ?? ""}
                disabled={busy === "focus" || !meta}
                onChange={async (e) => {
                  const state = e.target.value || null;
                  if (await setFocus(state)) toast("ok", state ? `This board covers ${state}` : "This board covers all of India");
                }}
                className="field"
              >
                <option value="">All of India</option>
                {meta?.states.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <p className="mt-2 text-xs text-ink3">
              Many places in India share a name. If your team works in one state, choose it, and new messages that say only "Rampur" are looked for there first. Messages that name
              another state are still read.
            </p>
          </Block>
          <Block icon={UserRound} title="Your name on this board">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setOperator(name);
                toast("ok", "Name saved");
              }}
            >
              <label className="flex-1">
                <span className="sr-only">Your name</span>
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="field" autoComplete="name" />
              </label>
              <Button type="submit" look="primary" disabled={!name.trim() || name.trim() === operator}>
                Save
              </Button>
            </form>
            <p className="mt-2 text-xs text-ink3">Written next to each action in an incident's history. Kept in this browser.</p>
          </Block>
          <Block icon={ShieldCheck} title="Privacy and safety">
            <ul className="list-disc space-y-1.5 pl-4 text-ink2 marker:text-ink3">
              <li>Phone numbers, emails, links and personal names are hidden before a message is stored, shown or sent to a language model.</li>
              <li>Nothing is sent to the people who wrote in, or to teams. A person copies the reply and sends it.</li>
              <li>A message that says "we are safe" never closes an incident by itself.</li>
              <li>This is a prototype. In an emergency in India, call 112.</li>
            </ul>
          </Block>
        </div>
        <div className="grid gap-3">
          <Block icon={Link2} title="Public report form">
            <p className="text-ink2">Anyone with this link can send a message to this board, in English or eleven Indian languages. They cannot see the board.</p>
            <div className="mt-3 flex gap-4 max-sm:flex-col">
              {code && <QR text={link} />}
              <div className="min-w-0 flex-1">
                <label htmlFor="report-link" className="mb-1.5 block text-xs text-ink2">
                  Link
                </label>
                <input id="report-link" readOnly value={link} onFocus={(e) => e.target.select()} className="field" />
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button icon={copied === "link" ? Check : Copy} onClick={() => copy("link", link)}>
                    {copied === "link" ? "Copied" : "Copy link"}
                  </Button>
                  <a
                    href={`/report/${code}`}
                    target="_blank"
                    rel="noopener"
                    className="press inline-flex h-9 items-center rounded-control px-3.5 font-medium text-[#8ccbff] hover:bg-hover"
                  >
                    Open the form
                  </a>
                </div>
              </div>
            </div>
          </Block>
          <Block icon={BrainCircuit} title="How messages are read">
            <ul className="space-y-2.5">
              {[
                {
                  name: "Keyword rules",
                  on: true,
                  text: `English, Malayalam and Hindi, with shorter word lists for nine more languages, and ${meta ? number(meta.places) : "550,000 or so"} places across India`,
                },
                {
                  name: "Trained filter",
                  on: !!meta?.filter_model,
                  text: meta?.evaluation
                    ? `Learned from ${number(meta.evaluation.train_size)} real tweets sent during ${meta.evaluation.events} floods and storms. English only`
                    : "Not on this server",
                },
                {
                  name: "Language model",
                  on: !!meta?.ai.provider,
                  text: meta?.ai.provider
                    ? `${meta.ai.model}${meta.ai.error ? ". Last call failed, so rules are filling in" : ""}`
                    : "No key is set, so the rules and the filter do all the reading",
                },
              ].map((r) => (
                <li key={r.name} className="flex items-start gap-3">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{r.name}</span>
                    <span className="block text-xs text-ink2">{r.text}</span>
                  </span>
                  <Chip tone={r.on ? (meta?.ai.error && r.name === "Language model" ? "warn" : "ok") : "plain"}>{r.on ? "On" : "Off"}</Chip>
                </li>
              ))}
            </ul>
          </Block>
          {dataset !== "live" && (
            <Block icon={RotateCcw} title="Start over">
              <p className="text-ink2">Clears every assignment and edit, and plays the messages again from the first one.</p>
              <Button className="mt-3" icon={RotateCcw} busy={busy === "replay:restart"} onClick={async () => (await control("restart")) && void control("play")}>
                Restart this board
              </Button>
            </Block>
          )}
        </div>
      </div>

      <Dialog open={!!next} onClose={() => setNext(null)} title="Replace what is on this board?">
        <p className="text-ink2">Loading {next && DATASET[next].name.toLowerCase()} clears the incidents, assignments and edits you have now.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button size="lg" autoFocus onClick={() => setNext(null)}>
            Cancel
          </Button>
          <Button size="lg" look="primary" onClick={() => next && void load(next)}>
            Replace
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
