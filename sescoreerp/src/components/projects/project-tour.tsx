import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import { useLang } from "@/lib/project-i18n";

/**
 * One-time guided tour of the project dashboard. Spotlights elements marked with
 * `data-tour="<id>"`; steps whose target is not on the page (role-hidden) are skipped.
 * Re-open any time with `startProjectTour()`; "seen" state is per browser.
 */
const SEEN_KEY = "ses.tour.project.v1";
const START_EVT = "ses:tour:start";

export function startProjectTour() { window.dispatchEvent(new CustomEvent(START_EVT)); }

type Step = { id: string; title: string; hi: string; body: string; bodyHi: string };

const STEPS: Step[] = [
  { id: "focus", title: "Today for you", hi: "आज आपके लिए", body: "The first line tells you what needs attention today, based on your role. Click any item to go there.", bodyHi: "पहली लाइन बताती है आज किस पर ध्यान देना है, आपके रोल के हिसाब से। किसी भी आइटम पर क्लिक करें।" },
  { id: "setup", title: "Getting started", hi: "शुरुआत करें", body: "A new project shows these setup steps. Each chip opens the right place; the card disappears when all are done.", bodyHi: "नए प्रोजेक्ट में ये सेटअप स्टेप्स दिखते हैं। हर चिप सही जगह खोलती है; सब पूरे होने पर कार्ड हट जाता है।" },
  { id: "kpis", title: "Key numbers", hi: "मुख्य आंकड़े", body: "Money, progress and site health at a glance. Hover the ⓘ next to any label for a plain explanation.", bodyHi: "पैसा, प्रगति और साइट की स्थिति एक नज़र में। किसी भी लेबल के पास ⓘ पर होवर करें — आसान भाषा में समझ आएगा।" },
  { id: "charts", title: "Progress & cost", hi: "प्रगति और खर्च", body: "Progress split, budget vs actual and the planned-vs-actual trend. Empty cards show the next step to fill them.", bodyHi: "प्रगति, बजट बनाम खर्च और प्लान बनाम असली ट्रेंड। खाली कार्ड बताते हैं आगे क्या करना है।" },
  { id: "actions", title: "Actions & risks", hi: "कार्रवाई और रिस्क", body: "Found automatically from live data. Each one says why it matters and what to do (→). Click to jump to the right screen.", bodyHi: "लाइव डेटा से अपने आप मिले। हर एक बताता है क्यों ज़रूरी है और क्या करें (→)। क्लिक करके सही स्क्रीन पर जाएँ।" },
  { id: "ai", title: "AI assistant", hi: "AI असिस्टेंट", body: "Ask in plain words — 'is this project on track?'. Answers use only this project's data.", bodyHi: "आसान शब्दों में पूछें — 'क्या प्रोजेक्ट सही चल रहा है?'। जवाब सिर्फ इसी प्रोजेक्ट के डेटा से।" },
  { id: "tabs", title: "Everything else", hi: "बाकी सब", body: "Milestones, site reports, bills and more live in these tabs. Only tabs for your role are shown.", bodyHi: "माइलस्टोन, साइट रिपोर्ट, बिल वगैरह इन टैब्स में हैं। सिर्फ आपके रोल के टैब दिखते हैं।" },
];

export function ProjectTour({ autoStart }: { autoStart: boolean }) {
  const { lang } = useLang();
  const [steps, setSteps] = useState<Step[]>([]);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const open = steps.length > 0;

  const begin = useCallback(() => {
    const present = STEPS.filter((s) => document.querySelector(`[data-tour="${s.id}"]`));
    if (!present.length) return;
    setSteps(present);
    setI(0);
  }, []);

  const end = useCallback(() => {
    setSteps([]);
    setRect(null);
    try { localStorage.setItem(SEEN_KEY, "1"); } catch { /* ignore */ }
  }, []);

  // First visit: start once the dashboard has rendered.
  useEffect(() => {
    if (!autoStart) return;
    let seen = false;
    try { seen = localStorage.getItem(SEEN_KEY) === "1"; } catch { /* ignore */ }
    if (seen) return;
    const t = setTimeout(begin, 900);
    return () => clearTimeout(t);
  }, [autoStart, begin]);

  useEffect(() => {
    window.addEventListener(START_EVT, begin);
    return () => window.removeEventListener(START_EVT, begin);
  }, [begin]);

  // Position the spotlight on the current step's element.
  useLayoutEffect(() => {
    if (!open) return;
    const el = document.querySelector(`[data-tour="${steps[i].id}"]`) as HTMLElement | null;
    if (!el) { setRect(null); return; }
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    const measure = () => setRect(el.getBoundingClientRect());
    const t = setTimeout(measure, 350);
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => { clearTimeout(t); window.removeEventListener("resize", measure); window.removeEventListener("scroll", measure, true); };
  }, [open, i, steps]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") end(); if (e.key === "ArrowRight") setI((x) => Math.min(steps.length - 1, x + 1)); if (e.key === "ArrowLeft") setI((x) => Math.max(0, x - 1)); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, steps.length, end]);

  if (!open) return null;
  const s = steps[i];
  const pad = 8;
  const vw = window.innerWidth, vh = window.innerHeight;
  // Card goes below the target when there is room, else above; clamped to the viewport.
  const cardW = Math.min(340, vw - 24);
  const below = rect ? rect.bottom + pad + 170 < vh : true;
  const top = rect ? (below ? rect.bottom + pad + 4 : Math.max(12, rect.top - pad - 180)) : vh / 2 - 90;
  const left = rect ? Math.min(Math.max(12, rect.left), vw - cardW - 12) : vw / 2 - cardW / 2;

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label="Guided tour">
      {/* Spotlight: a box with a huge shadow dims everything except the target. */}
      {rect ? (
        <div
          className="absolute rounded-lg ring-2 ring-primary transition-all duration-300 pointer-events-none"
          style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2, boxShadow: "0 0 0 9999px rgba(0,0,0,0.55)" }}
        />
      ) : (
        <div className="absolute inset-0 bg-black/55" />
      )}
      <div className="absolute inset-0" onClick={end} />
      <div className="absolute rounded-xl border bg-background shadow-2xl p-4 space-y-2" style={{ top, left, width: cardW }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Step {i + 1} of {steps.length}</div>
            <div className="text-sm font-semibold">{lang === "hi" ? s.hi : s.title}</div>
          </div>
          <button type="button" onClick={end} className="rounded p-1 hover:bg-muted" aria-label="Close tour"><X className="h-4 w-4" /></button>
        </div>
        <p className="text-xs leading-relaxed">{lang === "hi" ? s.bodyHi : s.body}</p>
        {lang !== "hi" && <p className="text-[11px] leading-relaxed text-muted-foreground">{s.bodyHi}</p>}
        <div className="flex items-center justify-between pt-1">
          <button type="button" onClick={end} className="text-xs text-muted-foreground hover:underline">{lang === "hi" ? "छोड़ें" : "Skip"}</button>
          <div className="flex gap-1.5">
            {i > 0 && <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setI(i - 1)}>{lang === "hi" ? "पीछे" : "Back"}</Button>}
            {i < steps.length - 1
              ? <Button size="sm" className="h-7 text-xs" onClick={() => setI(i + 1)}>{lang === "hi" ? "आगे" : "Next"}</Button>
              : <Button size="sm" className="h-7 text-xs" onClick={end}>{lang === "hi" ? "हो गया" : "Done"}</Button>}
          </div>
        </div>
        <div className="flex gap-1 pt-0.5">{steps.map((_, k) => <span key={k} className={`h-1 flex-1 rounded-full ${k <= i ? "bg-primary" : "bg-muted"}`} />)}</div>
      </div>
    </div>
  );
}
