// Executive-MIS page template (per the approved design): small-caps company line,
// title + baseline subtitle, view selector, pill tabs, uppercase-label KPI tiles,
// a "Health" card with progress rows + RAG badge, and numbered management actions.
// Reusable across hub pages so they all read the same way.
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

/* ---------- Header ---------- */
export function MisHeader({ company = "SES Projects Pvt. Ltd.", title, baseline, view, views, onView, right }: {
  company?: string; title: string; baseline?: ReactNode;
  view?: string; views?: { key: string; label: string }[]; onView?: (v: string) => void; right?: ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
      <div>
        <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">{company}</div>
        <h1 className="text-2xl md:text-[26px] font-semibold tracking-tight mt-0.5">{title}</h1>
        {baseline && <p className="text-sm text-muted-foreground mt-1">{baseline}</p>}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {right}
        {views && onView && (
          <Select value={view} onValueChange={onView}>
            <SelectTrigger className="w-44 h-9 bg-card"><SelectValue /></SelectTrigger>
            <SelectContent>{views.map((v) => <SelectItem key={v.key} value={v.key}>{v.label}</SelectItem>)}</SelectContent>
          </Select>
        )}
      </div>
    </div>
  );
}

/* ---------- Pill tabs ---------- */
export function MisTabs({ tabs, active, onChange }: { tabs: { key: string; label: string; to?: string }[]; active: string; onChange?: (k: string) => void }) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1 mb-4 -mx-1 px-1">
      {tabs.map((t) => {
        const cls = cn(
          "shrink-0 rounded-lg border px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap",
          active === t.key ? "bg-[#1f5fd1] border-[#1f5fd1] text-white shadow-sm" : "bg-card hover:border-primary/40 text-foreground",
        );
        return t.to && active !== t.key
          ? <Link key={t.key} to={t.to as any} className={cls}>{t.label}</Link>
          : <button key={t.key} type="button" onClick={() => onChange?.(t.key)} className={cls}>{t.label}</button>;
      })}
    </div>
  );
}

/* ---------- KPI tiles ---------- */
export function MisKpi({ label, value, sub, to, tone }: { label: string; value: ReactNode; sub?: ReactNode; to?: string; tone?: "warn" | "danger" | "ok" }) {
  const ring = tone === "danger" ? "border-red-500/40" : tone === "warn" ? "border-amber-500/40" : tone === "ok" ? "border-emerald-500/40" : "";
  const inner = (
    <Card className={cn("h-full", ring, to && "hover:border-primary/40 transition-colors")}>
      <CardContent className="p-5">
        <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{label}</div>
        <div className="text-[28px] leading-tight font-bold mt-2 truncate">{value}</div>
        {sub && <div className="text-xs text-muted-foreground mt-1.5 truncate">{sub}</div>}
      </CardContent>
    </Card>
  );
  return to ? <Link to={to as any} className="block h-full">{inner}</Link> : inner;
}

/* ---------- Health card ---------- */
export type Rag = "green" | "amber" | "red";
const RAG: Record<Rag, { badge: string; bar: string; label: string }> = {
  green: { badge: "bg-emerald-500/15 text-emerald-700", bar: "bg-emerald-500", label: "GREEN" },
  amber: { badge: "bg-amber-500/15 text-amber-700", bar: "bg-amber-500", label: "AMBER" },
  red: { badge: "bg-red-500/15 text-red-700", bar: "bg-red-500", label: "RED" },
};
export function MisHealth({ title, rag, ragNote, rows }: {
  title: string; rag: Rag; ragNote?: string;
  rows: { label: string; value: ReactNode; pct: number; rag?: Rag }[];
}) {
  return (
    <Card className="h-full">
      <CardContent className="p-5">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h3 className="text-base font-semibold">{title}</h3>
          <span className={cn("rounded-md px-2.5 py-1 text-[11px] font-bold tracking-wider", RAG[rag].badge)}>{RAG[rag].label}{ragNote ? ` — ${ragNote.toUpperCase()}` : ""}</span>
        </div>
        <div className="space-y-4">
          {rows.map((r) => (
            <div key={r.label}>
              <div className="flex items-center justify-between text-sm mb-1.5"><span className="text-muted-foreground">{r.label}</span><span className="font-semibold tabular-nums">{r.value}</span></div>
              <div className="h-1.5 rounded-full bg-muted overflow-hidden"><div className={cn("h-full rounded-full transition-all", RAG[r.rag ?? rag].bar)} style={{ width: `${Math.max(0, Math.min(100, r.pct))}%` }} /></div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

/* ---------- Numbered management actions ---------- */
export type MisAction = { title: string; detail: string; tone: "red" | "amber" | "blue" | "green"; to?: string };
const ACTION: Record<MisAction["tone"], string> = {
  red: "border-l-red-500 bg-red-500/5",
  amber: "border-l-amber-500 bg-amber-500/5",
  blue: "border-l-[#1f5fd1] bg-[#1f5fd1]/5",
  green: "border-l-emerald-500 bg-emerald-500/5",
};
export function MisActions({ title = "Today's Management Actions", actions, empty = "All clear — nothing needs a decision today." }: { title?: string; actions: MisAction[]; empty?: string }) {
  return (
    <Card className="h-full">
      <CardContent className="p-5">
        <h3 className="text-base font-semibold mb-4">{title}</h3>
        {actions.length === 0 ? <p className="text-sm text-muted-foreground rounded-lg border border-dashed p-4 text-center">{empty}</p> : (
          <div className="space-y-3">
            {actions.map((a, i) => {
              const body = (
                <div className={cn("rounded-lg border border-l-4 px-4 py-3", ACTION[a.tone], a.to && "hover:brightness-[0.98] transition")}>
                  <div className="font-semibold text-[15px]">{i + 1}. {a.title}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{a.detail}</div>
                </div>
              );
              return a.to ? <Link key={i} to={a.to as any} className="block">{body}</Link> : <div key={i}>{body}</div>;
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/* ---------- Section card (list panels) ---------- */
export function MisPanel({ title, link, children }: { title: ReactNode; link?: { to: string; label?: string }; children: ReactNode }) {
  return (
    <Card className="h-full">
      <CardContent className="p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base font-semibold">{title}</h3>
          {link && <Link to={link.to as any} className="text-xs font-medium text-[#1f5fd1] hover:underline">{link.label ?? "View all →"}</Link>}
        </div>
        {children}
      </CardContent>
    </Card>
  );
}
