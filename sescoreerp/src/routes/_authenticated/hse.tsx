import { createFileRoute, Link, Outlet, useLocation } from "@tanstack/react-router";
import { PageHeader } from "@/components/app-shell";
import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { AlertTriangle, ShieldAlert, FileCheck2, Megaphone } from "lucide-react";

export const Route = createFileRoute("/_authenticated/hse")({ component: HSELayout });

const TABS = [
  { to: "/hse", label: "Overview", exact: true },
  { to: "/hse/incidents", label: "Incidents" },
  { to: "/hse/toolbox", label: "Toolbox Talks" },
  { to: "/hse/permits", label: "Permits to Work" },
];

function HSELayout() {
  const loc = useLocation();
  const onIndex = loc.pathname === "/hse";
  return (
    <div className="space-y-4">
      <PageHeader title="Health, Safety & Environment" subtitle="Incidents, toolbox talks, permits-to-work" />
      <div className="flex gap-1 border-b overflow-x-auto">
        {TABS.map((t) => {
          const active = t.exact ? loc.pathname === t.to : loc.pathname.startsWith(t.to);
          return (
            <Link key={t.to} to={t.to}
              className={cn("px-3 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap",
                active ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}
            >{t.label}</Link>
          );
        })}
      </div>
      {onIndex ? <HSEOverview /> : <Outlet />}
    </div>
  );
}

function HSEOverview() {
  const [k, setK] = useState({ open: 0, critical: 0, talks30: 0, activePermits: 0, expiringSoon: 0 });
  useEffect(() => {
    (async () => {
      const since = new Date(Date.now() - 30 * 86400000).toISOString();
      const soon = new Date(Date.now() + 24 * 3600000).toISOString();
      const [a, b, c, d, e] = await Promise.all([
        supabase.from("hse_incidents").select("id", { count: "exact", head: true }).neq("status", "closed"),
        supabase.from("hse_incidents").select("id", { count: "exact", head: true }).in("severity", ["high", "critical"]).neq("status", "closed"),
        supabase.from("hse_toolbox_talks").select("id", { count: "exact", head: true }).gte("talk_date", since.slice(0, 10)),
        supabase.from("hse_permits").select("id", { count: "exact", head: true }).eq("status", "active"),
        supabase.from("hse_permits").select("id", { count: "exact", head: true }).eq("status", "active").lt("valid_to", soon),
      ]);
      setK({
        open: a.count || 0, critical: b.count || 0,
        talks30: c.count || 0, activePermits: d.count || 0, expiringSoon: e.count || 0,
      });
    })();
  }, []);

  const tiles = [
    { icon: AlertTriangle, label: "Open Incidents", value: k.open, tone: "text-amber-600" },
    { icon: ShieldAlert, label: "High/Critical Open", value: k.critical, tone: "text-red-600" },
    { icon: Megaphone, label: "Toolbox Talks (30d)", value: k.talks30, tone: "text-blue-600" },
    { icon: FileCheck2, label: "Active Permits", value: k.activePermits, tone: "text-emerald-600" },
    { icon: AlertTriangle, label: "Expiring < 24h", value: k.expiringSoon, tone: "text-orange-600" },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
      {tiles.map((t) => (
        <Card key={t.label}>
          <CardContent className="p-4">
            <div className={cn("text-xs flex items-center gap-1", t.tone)}><t.icon className="w-3 h-3" /> {t.label}</div>
            <div className={cn("text-2xl font-bold mt-1", t.tone)}>{t.value}</div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
