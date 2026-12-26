import { Check, Copy, Pencil, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { isOpen, LANGUAGE } from "@/lib/format";
import { useBoard } from "@/lib/store";
import type { Incident, Language } from "@/lib/types";
import { Button, cx, IconButton, useCopy } from "../ui";

export function Drafts({ incident }: { incident: Incident }) {
  const save = useBoard((s) => s.editReply);
  const busy = useBoard((s) => s.busy);
  const { copied, copy } = useCopy();
  const [open, setOpen] = useState<Language | null>(null);
  const [text, setText] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => setOpen(null), [incident.id]);
  useEffect(() => {
    if (open) area.current?.focus();
  }, [open]);
  const locked = incident.reply_approved || !isOpen(incident);
  // The languages people wrote in come first.
  const drafts = Object.keys(incident.replies) as Language[];
  const rows = [...drafts.filter((l) => incident.languages.includes(l)), ...drafts.filter((l) => !incident.languages.includes(l))];
  const words = (l: Language) => incident.replies[l] ?? "";

  return (
    <section aria-label="Draft replies">
      <div className="mb-2 flex items-center">
        <h3 className="text-[13px] font-semibold">{incident.reply_approved ? "Approved replies" : "Draft replies"}</h3>
        <Button
          size="sm"
          look="quiet"
          icon={copied === "all" ? Check : Copy}
          className="-mr-2 ml-auto"
          onClick={() => copy("all", rows.map((l) => `${LANGUAGE[l].own}\n${words(l)}`).join("\n\n"))}
        >
          {copied === "all" ? "Copied" : "Copy all"}
        </Button>
      </div>
      <div className="divide-y divide-sep overflow-hidden rounded-card border border-line bg-panel2">
        {rows.map((l) => (
          <div key={l} className="px-3 py-2.5">
            <div className="flex h-7 items-center gap-1">
              <span className="text-xs font-semibold text-ink2">
                {LANGUAGE[l].name}
                {incident.replies_edited.includes(l) && <span className="font-normal text-[#f7c66f]">, edited</span>}
              </span>
              <span className="ml-auto flex">
                {incident.replies_edited.includes(l) && open !== l && !locked && (
                  <IconButton
                    label={`Restore the original ${LANGUAGE[l].name} draft`}
                    icon={RotateCcw}
                    className="size-7 max-md:size-11"
                    disabled={!!busy}
                    onClick={() => save(incident.id, l, "")}
                  />
                )}
                {open !== l && !locked && (
                  <IconButton
                    label={`Edit the ${LANGUAGE[l].name} draft`}
                    icon={Pencil}
                    className="size-7 max-md:size-11"
                    onClick={() => {
                      setText(words(l));
                      setOpen(l);
                    }}
                  />
                )}
                <IconButton
                  label={copied === l ? "Copied" : `Copy the ${LANGUAGE[l].name} draft`}
                  icon={copied === l ? Check : Copy}
                  className={cx("size-7 max-md:size-11", copied === l && "text-ok")}
                  onClick={() => copy(l, words(l))}
                />
              </span>
            </div>
            {open === l ? (
              <div className="pt-1 pb-0.5">
                <textarea
                  ref={area}
                  lang={l}
                  aria-label={`${LANGUAGE[l].name} reply`}
                  maxLength={900}
                  rows={6}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  className="field text-[13px]"
                />
                <div className="mt-2 flex items-center justify-end gap-2">
                  <span className="mr-auto text-[11px] text-ink3 tabular-nums">{text.length} of 900</span>
                  <Button size="sm" look="quiet" onClick={() => setOpen(null)}>
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    look="primary"
                    busy={busy === "reply"}
                    disabled={!text.trim() || text === words(l)}
                    onClick={async () => (await save(incident.id, l, text.trim())) && setOpen(null)}
                  >
                    Save reply
                  </Button>
                </div>
              </div>
            ) : (
              <p lang={l} className="line-clamp-2 text-[13px] text-ink hover:line-clamp-none focus-within:line-clamp-none">
                {words(l)}
              </p>
            )}
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-ink3">
        ReliefRadar never sends these. Copy one and reply through your own channel. No native speaker has checked the wording outside English yet, so have someone read it first.
      </p>
    </section>
  );
}
