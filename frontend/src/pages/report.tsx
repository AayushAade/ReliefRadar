import { CircleCheck, LocateFixed, Phone, Send, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { useParams } from "react-router";
import { Button, cx } from "@/components/ui";
import { Mark } from "@/components/ui/logo";
import { api, type ApiError } from "@/lib/api";
import type { Language, Need, Receipt } from "@/lib/types";
import { useTitle } from "@/lib/use";

interface Words {
  title: string;
  hint: string;
  label: string;
  example: string;
  locate: string;
  located: string;
  noLocate: string;
  send: string;
  call: string;
  demo: string;
  got: string;
  need: string;
  people: string;
  place: string;
  noPlace: string;
  notUrgent: string;
  another: string;
  closed: string;
  privacy: string;
  needs: Record<Need, string>;
}
const T: Record<Language, Words> = {
  en: {
    title: "Tell us what is happening",
    hint: "Say where you are, how many people are with you, and what you need.",
    label: "Your message",
    example: "Water has reached the first floor. 5 people near the temple in Aranmula, one baby. We need a boat.",
    locate: "Add my location",
    located: "Location added",
    noLocate: "Your phone did not share a location. Write the place in your message.",
    send: "Send",
    call: "If anyone is in immediate danger, call 112 now.",
    demo: "This is a demonstration. No rescue service reads this form.",
    got: "Your message was received",
    need: "Need",
    people: "People",
    place: "Place",
    noPlace: "We could not find the place. Send another message with the name of your town or village.",
    notUrgent: "It did not read as a call for help. If you do need help, write what you need and where you are.",
    another: "Send another message",
    closed: "This form is not open",
    privacy: "Phone numbers and names are hidden before your message is stored.",
    needs: { rescue: "Rescue", medical: "Medical help", water: "Drinking water", food: "Food", shelter: "Shelter", supplies: "Supplies" },
  },
  ml: {
    title: "എന്താണ് സംഭവിക്കുന്നതെന്ന് പറയൂ",
    hint: "നിങ്ങൾ എവിടെയാണ്, എത്ര പേരുണ്ട്, എന്താണ് വേണ്ടത് എന്ന് എഴുതുക.",
    label: "നിങ്ങളുടെ സന്ദേശം",
    example: "ഒന്നാം നില വരെ വെള്ളം കയറി. ആറന്മുള അമ്പലത്തിനടുത്ത് 5 പേർ, ഒരു കുഞ്ഞുണ്ട്. ബോട്ട് വേണം.",
    locate: "എന്റെ സ്ഥാനം ചേർക്കുക",
    located: "സ്ഥാനം ചേർത്തു",
    noLocate: "ഫോണിൽ നിന്ന് സ്ഥാനം ലഭിച്ചില്ല. സ്ഥലപ്പേര് സന്ദേശത്തിൽ എഴുതുക.",
    send: "അയയ്ക്കുക",
    call: "ആരെങ്കിലും ഉടനടി അപകടത്തിലാണെങ്കിൽ ഇപ്പോൾ തന്നെ 112-ൽ വിളിക്കുക.",
    demo: "ഇതൊരു പരീക്ഷണ മാതൃകയാണ്. രക്ഷാപ്രവർത്തകർ ഈ ഫോം വായിക്കുന്നില്ല.",
    got: "നിങ്ങളുടെ സന്ദേശം ലഭിച്ചു",
    need: "ആവശ്യം",
    people: "ആളുകൾ",
    place: "സ്ഥലം",
    noPlace: "സ്ഥലം കണ്ടെത്താനായില്ല. നിങ്ങളുടെ പട്ടണത്തിന്റെയോ ഗ്രാമത്തിന്റെയോ പേര് എഴുതി വീണ്ടും അയയ്ക്കുക.",
    notUrgent: "ഇത് സഹായാഭ്യർത്ഥനയായി തോന്നിയില്ല. സഹായം വേണമെങ്കിൽ എന്താണ് വേണ്ടതെന്നും എവിടെയാണെന്നും എഴുതുക.",
    another: "മറ്റൊരു സന്ദേശം അയയ്ക്കുക",
    closed: "ഈ ഫോം ഇപ്പോൾ ലഭ്യമല്ല",
    privacy: "സന്ദേശം സൂക്ഷിക്കുന്നതിന് മുമ്പ് ഫോൺ നമ്പറുകളും പേരുകളും മറയ്ക്കും.",
    needs: { rescue: "രക്ഷാപ്രവർത്തനം", medical: "ചികിത്സാ സഹായം", water: "കുടിവെള്ളം", food: "ഭക്ഷണം", shelter: "താമസസൗകര്യം", supplies: "അവശ്യസാധനങ്ങൾ" },
  },
  hi: {
    title: "बताइए क्या हो रहा है",
    hint: "लिखिए कि आप कहाँ हैं, कितने लोग हैं और क्या चाहिए।",
    label: "आपका संदेश",
    example: "पहली मंज़िल तक पानी आ गया है। आरनमुला में मंदिर के पास 5 लोग हैं, एक बच्चा भी है। नाव चाहिए।",
    locate: "मेरी जगह जोड़ें",
    located: "जगह जोड़ दी गई",
    noLocate: "फ़ोन से जगह नहीं मिली। संदेश में जगह का नाम लिखें।",
    send: "भेजें",
    call: "अगर किसी की जान को तुरंत ख़तरा है, तो अभी 112 पर कॉल करें।",
    demo: "यह एक प्रदर्शन है। कोई बचाव सेवा यह फ़ॉर्म नहीं पढ़ती।",
    got: "आपका संदेश मिल गया",
    need: "ज़रूरत",
    people: "लोग",
    place: "जगह",
    noPlace: "जगह का पता नहीं चला। अपने शहर या गाँव का नाम लिखकर दोबारा भेजें।",
    notUrgent: "यह मदद की माँग नहीं लगी। अगर मदद चाहिए, तो लिखें कि क्या चाहिए और आप कहाँ हैं।",
    another: "एक और संदेश भेजें",
    closed: "यह फ़ॉर्म अभी खुला नहीं है",
    privacy: "संदेश सहेजने से पहले फ़ोन नंबर और नाम छिपा दिए जाते हैं।",
    needs: { rescue: "बचाव", medical: "इलाज", water: "पीने का पानी", food: "खाना", shelter: "रहने की जगह", supplies: "ज़रूरी सामान" },
  },
};
const NAMES: [Language, string][] = [
  ["ml", "മലയാളം"],
  ["en", "English"],
  ["hi", "हिन्दी"],
];
const guess = (): Language => (navigator.languages.some((l) => l.startsWith("ml")) ? "ml" : navigator.languages[0]?.startsWith("hi") ? "hi" : "en");

export default function Report() {
  const { code = "" } = useParams();
  const [lang, setLang] = useState<Language>(guess);
  const [text, setText] = useState("");
  const [here, setHere] = useState<{ lat: number; lon: number }>();
  const [locating, setLocating] = useState<"idle" | "busy" | "failed">("idle");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [closed, setClosed] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const t = T[lang];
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
        <div role="radiogroup" aria-label="Language" className="ml-auto flex rounded-control border border-line bg-panel2 p-0.5">
          {NAMES.map(([l, name]) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={l === lang}
              lang={l}
              onClick={() => setLang(l)}
              className={cx("press h-10 rounded-[7px] px-3.5 text-sm font-medium", l === lang ? "bg-[#1f4f86] text-white" : "text-ink2")}
            >
              {name}
            </button>
          ))}
        </div>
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
                      [t.place, receipt.place ?? ""],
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
                {receipt.precision === "none" && <p className="mt-3 rounded-card bg-[#2b210f] p-3 text-sm text-[#f9cf86]">{t.noPlace}</p>}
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
