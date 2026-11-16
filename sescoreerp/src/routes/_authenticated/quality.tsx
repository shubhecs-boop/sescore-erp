import { createFileRoute, Link, Outlet, useLocation } from "@tanstack/react-router";
import { PageHeader } from "@/components/app-shell";
import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { CheckCircle2, AlertCircle, ListChecks } from "lucide-react";

export const Route = createFileRoute("/_authenticated/quality")({ component: QualityLayout });

const TABS = [
  { to: "/quality", label: "Overview", exact: true },
  { to: "/quality/inspections", label: "Inspections" },
  { to: "/quality/templates", label: "Checklists" },
  { to: "/quality/ncrs", label: "NCRs" },
];

function QualityLayout() {
  const loc = useLocation();
  const onIndex = loc.pathname === "/quality";
  return (
    <div className="space-y-4">
      <PageHeader title="Quality Assurance" subtitle="Inspections, checklists & non-conformance reports" />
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
      {onIndex ? <QualityOverview /> : <Outlet />}
    </div>
  );
}

function QualityOverview() {
  const [k, setK] = useState({ insp30: 0, passRate: 0, openNcrs: 0, overdueNcrs: 0 });
  useEffect(() => {
    (async () => {
      const since = new Date(Date.now() - 30 * 86400000).toISOString();
      const today = new Date().toISOString().slice(0, 10);
      const [insp, ncrOpen, ncrOverdue] = await Promise.all([
        supabase.from("qa_inspections").select("status").gte("performed_at", since),
        supabase.from("qa_ncrs").select("id", { count: "exact", head: true }).neq("status", "closed"),
        supabase.from("qa_ncrs").select("id", { count: "exact", head: true }).neq("status", "closed").lt("target_close_date", today),
      ]);
      const total = insp.data?.length || 0;
      const pass = (insp.data || []).filter((i: any) => i.status === "pass").length;
      setK({
        insp30: total,
        passRate: total ? Math.round((pass / total) * 100) : 0,
        openNcrs: ncrOpen.count || 0,
        overdueNcrs: ncrOverdue.count || 0,
      });
    })();
  }, []);

  const tiles = [
    { icon: ListChecks, label: "Inspections (30d)", value: k.insp30, tone: "text-blue-600" },
    { icon: CheckCircle2, label: "Pass Rate", value: `${k.passRate}%`, tone: "text-emerald-600" },
    { icon: AlertCircle, label: "Open NCRs", value: k.openNcrs, tone: "text-amber-600" },
    { icon: AlertCircle, label: "Overdue NCRs", value: k.overdueNcrs, tone: "text-red-600" },
  ];
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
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
