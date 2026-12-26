import { CircleCheck, Languages, LocateFixed, Phone, Send, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { useParams } from "react-router";
import { Button } from "@/components/ui";
import { Mark } from "@/components/ui/logo";
import { api, type ApiError } from "@/lib/api";
import { LANGUAGE } from "@/lib/format";
import { FORM_LANGUAGES, WORDS, type FormLanguage, type Words } from "@/lib/report-words";
import type { Receipt } from "@/lib/types";
import { useTitle } from "@/lib/use";

/** The first language on this phone that the form speaks. */
const guess = (): FormLanguage => navigator.languages.map((l) => l.slice(0, 2) as FormLanguage).find((l) => FORM_LANGUAGES.includes(l)) ?? "en";

export default function Report() {
  const { code = "" } = useParams();
  const [lang, setLang] = useState<FormLanguage>(guess);
  const [text, setText] = useState("");
  const [here, setHere] = useState<{ lat: number; lon: number }>();
  const [locating, setLocating] = useState<"idle" | "busy" | "failed">("idle");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [closed, setClosed] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const t: Words = WORDS[lang];
  useTitle(`${t.title}, ReliefRadar`);
  useEffect(() => {
    api.reportOpen(code).catch((e: ApiError) => e.status === 404 && setClosed(e.message));
  }, [code]);
  useEffect(() => {
    document.documentElement.lang = lang;
    return () => {
      document.documentElement.lang = "en";
    };
  }, [lang]);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col px-4 pt-4 pb-10 text-[15px]">
      <header className="flex items-center gap-3">
        <Mark className="h-6 w-12" />
        <label className="relative ml-auto flex items-center">
          <span className="sr-only">Language</span>
          <Languages className="pointer-events-none absolute left-3 size-[18px] text-[#8ccbff]" aria-hidden />
          <select value={lang} onChange={(e) => setLang(e.target.value as FormLanguage)} className="field !h-11 !w-auto !pr-3 !pl-10 !text-base font-medium">
            {FORM_LANGUAGES.map((l) => (
              <option key={l} value={l} lang={l}>
                {LANGUAGE[l].own}
              </option>
            ))}
          </select>
        </label>
      </header>

      <a href="tel:112" className="press mt-5 flex items-center gap-3 rounded-card border border-[#7a2836] bg-[#35151e] p-4 font-semibold text-[#ffc9cd]">
        <Phone className="size-5 shrink-0" aria-hidden />
        {t.call}
      </a>
      <p className="mt-2 text-sm text-[#f7c66f]">{t.demo}</p>

      <main className="mt-6">
        {closed ? (
          <div className="panel p-6">
            <h1 className="text-xl font-[650]">{t.closed}</h1>
            <p className="mt-2 text-ink2">{closed}</p>
          </div>
        ) : receipt ? (
          <div className="panel p-6" role="status">
            <CircleCheck className="size-8 text-ok" aria-hidden />
            <h1 className="mt-3 text-xl font-[650]">{t.got}</h1>
            {receipt.understood ? (
              <>
                <dl className="mt-4 divide-y divide-sep">
                  {(
                    [
                      [t.need, receipt.needs.map((n) => t.needs[n]).join(", ")],
                      [t.people, receipt.people ? String(receipt.people) : ""],
                      [t.place, [receipt.place ?? receipt.unsure, receipt.state].filter((x, n, all) => x && all.indexOf(x) === n).join(", ")],
                    ] as const
                  )
                    .filter((r) => r[1])
                    .map(([k, v]) => (
                      <div key={k} className="flex gap-4 py-2.5">
                        <dt className="w-24 shrink-0 text-ink2">{k}</dt>
                        <dd className="font-medium">{v}</dd>
                      </div>
                    ))}
                </dl>
                {receipt.precision === "none" && <p className="mt-3 rounded-card bg-[#2b210f] p-3 text-sm text-[#f9cf86]">{receipt.unsure ? t.which : t.noPlace}</p>}
              </>
            ) : (
              <p className="mt-2 text-ink2">{t.notUrgent}</p>
            )}
            <Button
              size="lg"
              className="mt-5 w-full"
              onClick={() => {
                setReceipt(null);
                setText("");
              }}
            >
              {t.another}
            </Button>
          </div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setProblem(null);
              try {
                setReceipt(await api.report(code, text.trim(), here));
              } catch (err) {
                if ((err as ApiError).status === 404) setClosed((err as Error).message);
                else setProblem((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <h1 className="text-[26px] leading-tight font-[650] tracking-[-0.02em]">{t.title}</h1>
            <p className="mt-2 text-ink2">{t.hint}</p>
            <label htmlFor="message" className="mt-5 mb-1.5 block text-sm font-medium">
              {t.label}
            </label>
            <textarea
              id="message"
              required
              minLength={3}
              maxLength={1200}
              rows={6}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t.example}
              className="field !text-base"
            />
            <Button
              size="lg"
              className="mt-3 w-full"
              icon={LocateFixed}
              busy={locating === "busy"}
              onClick={() => {
                if (!navigator.geolocation) return setLocating("failed");
                setLocating("busy");
                navigator.geolocation.getCurrentPosition(
                  (p) => {
                    setHere({ lat: p.coords.latitude, lon: p.coords.longitude });
                    setLocating("idle");
                  },
                  () => setLocating("failed"),
                  { enableHighAccuracy: true, timeout: 12_000 },
                );
              }}
            >
              {here ? t.located : t.locate}
            </Button>
            {locating === "failed" && <p className="mt-2 text-sm text-[#f7c66f]">{t.noLocate}</p>}
            {problem && (
              <p role="alert" className="mt-3 flex gap-2 rounded-card border border-[#7a2836] bg-[#35151e] p-3 text-sm text-[#ffc9cd]">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                {problem}
              </p>
            )}
            <Button size="lg" look="primary" type="submit" icon={Send} busy={busy} disabled={text.trim().length < 3} className="mt-3 h-13 w-full !text-base">
              {t.send}
            </Button>
            <p className="mt-3 text-sm text-ink3">{t.privacy}</p>
          </form>
        )}
      </main>
    </div>
  );
}
