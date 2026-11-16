import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "@/components/ui/calendar";
import {
  ArrowLeft,
  CalendarDays,
  AlertTriangle,
  ShieldCheck,
  Clock,
  Megaphone,
  FileText,
} from "lucide-react";
import {
  format,
  isSameDay,
  differenceInDays,
  differenceInHours,
  startOfMonth,
  endOfMonth,
  addMonths,
} from "date-fns";

export const Route = createFileRoute("/_authenticated/tenders/calendar")({
  component: CalendarPage,
});

type EventType = "publish" | "pre_bid" | "submission" | "emd_expiry" | "bg_expiry";

interface CalEvent {
  id: string;
  tenderId: string;
  tenderTitle: string;
  portal?: string | null;
  type: EventType;
  date: Date;
  meta?: string;
}

const TYPE_META: Record<EventType, { label: string; color: string; icon: typeof FileText }> = {
  publish:    { label: "Publish",        color: "bg-sky-500",    icon: Megaphone },
  pre_bid:    { label: "Pre-bid",        color: "bg-violet-500", icon: Clock },
  submission: { label: "Submission",     color: "bg-rose-600",   icon: FileText },
  emd_expiry: { label: "EMD expiry",     color: "bg-amber-500",  icon: ShieldCheck },
  bg_expiry:  { label: "BG / PBG expiry",color: "bg-orange-600", icon: ShieldCheck },
};

function CalendarPage() {
  const [month, setMonth] = useState<Date>(startOfMonth(new Date()));
  const [selectedDay, setSelectedDay] = useState<Date | undefined>(new Date());
  const [enabled, setEnabled] = useState<Record<EventType, boolean>>({
    publish: true, pre_bid: true, submission: true, emd_expiry: true, bg_expiry: true,
  });
  const [tenders, setTenders] = useState<any[]>([]);
  const [instruments, setInstruments] = useState<any[]>([]);

  // Fetch a 3-month window centered on current view so navigation feels instant
  useEffect(() => {
    const from = startOfMonth(addMonths(month, -1)).toISOString();
    const to   = endOfMonth(addMonths(month, 1)).toISOString();
    supabase.from("tenders")
      .select("id,title,portal,publish_date,pre_bid_date,submission_deadline")
      .or(`publish_date.gte.${from.slice(0,10)},pre_bid_date.gte.${from},submission_deadline.gte.${from}`)
      .lte("submission_deadline", to)
      .then(({ data }) => setTenders(data ?? []));
    supabase.from("tender_emd_bg")
      .select("id,tender_id,instrument_type,validity_date,amount,reference_no,tenders(title,portal)")
      .gte("validity_date", from.slice(0, 10))
      .lte("validity_date", to.slice(0, 10))
      .then(({ data }) => setInstruments(data ?? []));
  }, [month]);

  const events: CalEvent[] = useMemo(() => {
    const out: CalEvent[] = [];
    for (const t of tenders) {
      if (t.publish_date && enabled.publish)
        out.push({ id: `${t.id}-pub`, tenderId: t.id, tenderTitle: t.title, portal: t.portal, type: "publish", date: new Date(t.publish_date) });
      if (t.pre_bid_date && enabled.pre_bid)
        out.push({ id: `${t.id}-pre`, tenderId: t.id, tenderTitle: t.title, portal: t.portal, type: "pre_bid", date: new Date(t.pre_bid_date) });
      if (t.submission_deadline && enabled.submission)
        out.push({ id: `${t.id}-sub`, tenderId: t.id, tenderTitle: t.title, portal: t.portal, type: "submission", date: new Date(t.submission_deadline) });
    }
    for (const i of instruments) {
      if (!i.validity_date) continue;
      const isBg = i.instrument_type !== "EMD";
      const type: EventType = isBg ? "bg_expiry" : "emd_expiry";
      if (!enabled[type]) continue;
      out.push({
        id: `${i.id}-exp`, tenderId: i.tender_id,
        tenderTitle: i.tenders?.title ?? "—", portal: i.tenders?.portal,
        type, date: new Date(i.validity_date),
        meta: `${i.instrument_type}${i.reference_no ? ` #${i.reference_no}` : ""}${i.amount ? ` · ₹${Number(i.amount).toLocaleString("en-IN")}` : ""}`,
      });
    }
    return out.sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [tenders, instruments, enabled]);

  const eventsByDay = useMemo(() => {
    const m = new Map<string, CalEvent[]>();
    for (const e of events) {
      const key = format(e.date, "yyyy-MM-dd");
      (m.get(key) ?? m.set(key, []).get(key)!).push(e);
    }
    return m;
  }, [events]);

  const dayEvents = selectedDay
    ? events.filter((e) => isSameDay(e.date, selectedDay))
    : [];

  // Alerts: pre-bid in next 7 days + EMD/BG expiry in next 30 days
  const now = new Date();
  const preBidAlerts = events.filter(
    (e) => e.type === "pre_bid" && differenceInDays(e.date, now) >= 0 && differenceInDays(e.date, now) <= 7
  );
  const expiryAlerts = events.filter(
    (e) => (e.type === "emd_expiry" || e.type === "bg_expiry") &&
           differenceInDays(e.date, now) >= 0 && differenceInDays(e.date, now) <= 30
  );

  const hasType = (d: Date, types: EventType[]): boolean =>
    eventsByDay.get(format(d, "yyyy-MM-dd"))?.some(e => types.includes(e.type)) ?? false;
  const hasPublish    = (d: Date) => hasType(d, ["publish"]);
  const hasPreBid     = (d: Date) => hasType(d, ["pre_bid"]);
  const hasSubmission = (d: Date) => hasType(d, ["submission"]);
  const hasExpiry     = (d: Date) => hasType(d, ["emd_expiry", "bg_expiry"]);

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" asChild>
        <Link to="/tenders"><ArrowLeft className="h-4 w-4 mr-1" />Back</Link>
      </Button>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold flex items-center gap-2">
          <CalendarDays className="h-6 w-6 text-primary" />Tender Calendar
        </h1>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(TYPE_META) as EventType[]).map((t) => {
            const m = TYPE_META[t];
            const on = enabled[t];
            return (
              <button
                key={t}
                onClick={() => setEnabled((s) => ({ ...s, [t]: !s[t] }))}
                className={`text-xs px-2.5 py-1 rounded-full border flex items-center gap-1.5 transition ${on ? "bg-background" : "bg-muted text-muted-foreground line-through"}`}
              >
                <span className={`h-2 w-2 rounded-full ${m.color}`} />{m.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Alerts */}
      {(preBidAlerts.length > 0 || expiryAlerts.length > 0) && (
        <div className="grid md:grid-cols-2 gap-3">
          {preBidAlerts.length > 0 && (
            <Card className="p-3 border-violet-300 bg-violet-50/60 dark:bg-violet-950/20">
              <div className="flex items-center gap-2 text-sm font-medium text-violet-900 dark:text-violet-200 mb-2">
                <Clock className="h-4 w-4" />Pre-bid meetings in next 7 days ({preBidAlerts.length})
              </div>
              <ul className="space-y-1 text-sm">
                {preBidAlerts.slice(0, 5).map((e) => (
                  <li key={e.id} className="flex justify-between gap-2">
                    <Link to="/tenders/$tenderId" params={{ tenderId: e.tenderId }} className="truncate hover:underline">{e.tenderTitle}</Link>
                    <span className="text-xs text-muted-foreground whitespace-nowrap">{format(e.date, "EEE dd MMM, HH:mm")}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {expiryAlerts.length > 0 && (
            <Card className="p-3 border-amber-300 bg-amber-50/60 dark:bg-amber-950/20">
              <div className="flex items-center gap-2 text-sm font-medium text-amber-900 dark:text-amber-200 mb-2">
                <AlertTriangle className="h-4 w-4" />EMD / BG expiring in next 30 days ({expiryAlerts.length})
              </div>
              <ul className="space-y-1 text-sm">
                {expiryAlerts.slice(0, 5).map((e) => (
                  <li key={e.id} className="flex justify-between gap-2">
                    <Link to="/tenders/$tenderId" params={{ tenderId: e.tenderId }} className="truncate hover:underline">
                      {e.tenderTitle} <span className="text-xs text-muted-foreground">· {e.meta}</span>
                    </Link>
                    <span className="text-xs text-muted-foreground whitespace-nowrap">{differenceInDays(e.date, now)}d</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}

      <div className="grid lg:grid-cols-[auto_1fr] gap-4">
        <Card className="p-3 w-fit">
          <Calendar
            mode="single"
            selected={selectedDay}
            onSelect={setSelectedDay}
            month={month}
            onMonthChange={setMonth}
            modifiers={{ publish: hasPublish, pre_bid: hasPreBid, submission: hasSubmission, expiry: hasExpiry }}
            modifiersClassNames={{
              publish:    "relative after:content-[''] after:absolute after:bottom-1 after:left-1 after:h-1.5 after:w-1.5 after:rounded-full after:bg-sky-500",
              pre_bid:    "relative before:content-[''] before:absolute before:bottom-1 before:left-3.5 before:h-1.5 before:w-1.5 before:rounded-full before:bg-violet-500",
              submission: "relative [&_button]:font-bold [&_button]:text-rose-600",
              expiry:     "relative after:content-[''] after:absolute after:top-1 after:right-1 after:h-1.5 after:w-1.5 after:rounded-full after:bg-amber-500",
            }}
            className="rounded-md"
          />
          <div className="mt-3 text-[11px] text-muted-foreground space-y-1">
            <div className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-sky-500" />Publish</div>
            <div className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-violet-500" />Pre-bid</div>
            <div className="flex items-center gap-1.5"><span className="font-bold text-rose-600">31</span>Submission deadline</div>
            <div className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-500" />EMD / BG expiry</div>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-baseline justify-between mb-3">
            <h2 className="font-semibold">
              {selectedDay ? format(selectedDay, "EEEE, dd MMM yyyy") : "Pick a day"}
            </h2>
            <span className="text-xs text-muted-foreground">{dayEvents.length} event{dayEvents.length === 1 ? "" : "s"}</span>
          </div>
          {dayEvents.length === 0 ? (
            <div className="text-sm text-muted-foreground py-10 text-center">No events on this day.</div>
          ) : (
            <ul className="space-y-2">
              {dayEvents.map((e) => {
                const m = TYPE_META[e.type];
                const Icon = m.icon;
                const hoursLeft = differenceInHours(e.date, new Date());
                return (
                  <li key={e.id}>
                    <Link to="/tenders/$tenderId" params={{ tenderId: e.tenderId }}>
                      <div className="flex gap-3 p-2.5 rounded-md border hover:border-primary/40 hover:bg-muted/40 transition">
                        <div className={`h-9 w-9 shrink-0 rounded-md ${m.color} text-white grid place-items-center`}>
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="outline" className="text-[10px]">{m.label}</Badge>
                            {e.portal && <Badge variant="secondary" className="text-[10px]">{e.portal}</Badge>}
                            <span className="font-medium truncate">{e.tenderTitle}</span>
                          </div>
                          <div className="text-xs text-muted-foreground mt-0.5">
                            {format(e.date, "HH:mm") !== "00:00" ? format(e.date, "HH:mm") : "All day"}
                            {e.meta && <> · {e.meta}</>}
                            {e.type === "submission" && hoursLeft >= 0 && (
                              <> · <span className="text-rose-600 font-medium">{hoursLeft < 24 ? `${hoursLeft}h` : `${Math.floor(hoursLeft/24)}d`} left</span></>
                            )}
                          </div>
                        </div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
