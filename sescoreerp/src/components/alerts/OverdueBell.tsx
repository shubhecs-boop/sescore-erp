import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import {
  computeOverdueAlerts, TIER_META, inr, type OverdueAlert, type OverdueTier,
} from "@/lib/alerts/overdue";

const SEEN_KEY = "ses.overdue.lastSeen";
const POLL_MS = 60_000;

export function OverdueBell() {
  const { hasRole } = useAuth();
  const allowed = hasRole(["super_admin", "admin", "tender_manager"]);
  const [alerts, setAlerts] = useState<OverdueAlert[]>([]);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(SEEN_KEY);
      return new Set(raw ? (JSON.parse(raw) as string[]) : []);
    } catch { return new Set(); }
  });

  async function load() {
    const [inv, pay, ven] = await Promise.all([
      supabase.from("vendor_invoices").select("id,invoice_no,invoice_date,due_date,status,total_amount,vendor_id,po_id"),
      supabase.from("vendor_payments").select("po_id,amount"),
      supabase.from("vendors").select("id,name"),
    ]);
    const next = computeOverdueAlerts(inv.data ?? [], pay.data ?? [], ven.data ?? []);
    // Toast newly-crossed overdue/critical (skip on first load)
    setAlerts((prev) => {
      if (prev.length > 0 || seen.size > 0) {
        for (const a of next) {
          if (a.tier === "due_soon") continue;
          if (seen.has(a.invoice_id)) continue;
          const fn = a.tier === "critical" ? toast.error : toast.warning;
          fn(`${TIER_META[a.tier].label}: ${a.vendor_name} · ${a.invoice_no}`, {
            description: `${inr(a.outstanding)} · ${a.days_past_due}d past due`,
            action: { label: "View", onClick: () => { window.location.href = "/procurement/aging"; } },
          });
        }
      }
      return next;
    });
  }

  useEffect(() => {
    if (!allowed) return;
    load();
    const t = setInterval(load, POLL_MS);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed]);

  const counts = useMemo(() => {
    const c = { due_soon: 0, overdue: 0, critical: 0, total: alerts.length };
    for (const a of alerts) c[a.tier]++;
    return c;
  }, [alerts]);

  function markAllSeen() {
    const ids = new Set(alerts.map((a) => a.invoice_id));
    setSeen(ids);
    try { localStorage.setItem(SEEN_KEY, JSON.stringify([...ids])); } catch {}
  }

  if (!allowed) return null;

  const grouped: Record<OverdueTier, OverdueAlert[]> = {
    critical: alerts.filter((a) => a.tier === "critical"),
    overdue:  alerts.filter((a) => a.tier === "overdue"),
    due_soon: alerts.filter((a) => a.tier === "due_soon"),
  };
  const hasCritical = counts.critical > 0;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label="Overdue invoice alerts">
          <AlertTriangle className={hasCritical ? "h-4 w-4 text-rose-600" : "h-4 w-4"} />
          {counts.total > 0 && (
            <Badge
              className={`absolute -top-1 -right-1 h-4 min-w-4 px-1 text-[10px] rounded-full ${
                hasCritical ? "" : "bg-amber-500 hover:bg-amber-500"
              }`}
              variant={hasCritical ? "destructive" : "default"}
            >
              {counts.total > 9 ? "9+" : counts.total}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-0">
        <div className="flex items-center justify-between p-3 border-b">
          <div>
            <div className="text-sm font-semibold">Overdue payments</div>
            <div className="text-[11px] text-muted-foreground">
              {counts.critical}c · {counts.overdue}o · {counts.due_soon}d
            </div>
          </div>
          {alerts.length > 0 && (
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={markAllSeen}>
              Mark all seen
            </Button>
          )}
        </div>
        <ScrollArea className="max-h-96">
          {alerts.length === 0 ? (
            <div className="p-6 text-center text-sm text-muted-foreground">No overdue invoices.</div>
          ) : (
            <div className="divide-y">
              {(Object.keys(grouped) as OverdueTier[]).map((tier) =>
                grouped[tier].length === 0 ? null : (
                  <div key={tier}>
                    <div className="px-3 pt-3 pb-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                      {TIER_META[tier].label} ({grouped[tier].length})
                    </div>
                    {grouped[tier].slice(0, 8).map((a) => (
                      <Link
                        key={a.invoice_id}
                        to="/procurement/aging"
                        onClick={() => setOpen(false)}
                        className="flex items-start gap-2 px-3 py-2 hover:bg-muted/60"
                      >
                        <Badge className={`${TIER_META[tier].badge} mt-0.5 text-[10px]`}>
                          {a.days_past_due >= 0 ? `${a.days_past_due}d` : `in ${-a.days_past_due}d`}
                        </Badge>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium truncate">{a.vendor_name}</div>
                          <div className="text-xs text-muted-foreground truncate">
                            {a.invoice_no} · <span className="tabular-nums">{inr(a.outstanding)}</span>
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                ),
              )}
            </div>
          )}
        </ScrollArea>
        <div className="p-2 border-t">
          <Button asChild variant="ghost" size="sm" className="w-full justify-center text-xs">
            <Link to="/procurement/aging" onClick={() => setOpen(false)}>
              Open aging dashboard <ExternalLink className="h-3 w-3 ml-1" />
            </Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
