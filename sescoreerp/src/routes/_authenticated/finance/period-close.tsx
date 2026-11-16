import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { ResponsiveTable } from "@/components/responsive-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Lock, LockOpen, CalendarRange } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/finance/period-close")({
  component: PeriodClosePage,
});

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function PeriodClosePage() {
  const qc = useQueryClient();
  const year = new Date().getFullYear();

  const { data: periods = [] } = useQuery({
    queryKey: ["accounting_periods", year],
    queryFn: async () => (await supabase.from("accounting_periods").select("*").eq("period_year", year).order("period_month")).data ?? [],
  });

  const periodMap = useMemo(() => {
    const m: Record<number, any> = {};
    periods.forEach((p: any) => (m[p.period_month] = p));
    return m;
  }, [periods]);

  const setStatus = useMutation({
    mutationFn: async ({ month, status }: { month: number; status: "open" | "soft_closed" | "closed" }) => {
      const existing = periodMap[month];
      if (existing) {
        const { error } = await supabase.from("accounting_periods").update({
          status,
          closed_at: status === "closed" ? new Date().toISOString() : null,
        } as any).eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("accounting_periods").insert({
          period_year: year, period_month: month, status,
          closed_at: status === "closed" ? new Date().toISOString() : null,
        } as any);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success("Period updated");
      qc.invalidateQueries({ queryKey: ["accounting_periods"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = MONTHS.map((label, idx) => {
    const month = idx + 1;
    const p = periodMap[month];
    return { month, label, status: p?.status ?? "open", closed_at: p?.closed_at };
  });

  return (
    <div className="space-y-4">
      <PageHeader title="Period Close" subtitle={`Lock accounting periods for ${year}`} />

      <Card><CardContent className="p-4 text-sm text-muted-foreground flex items-start gap-2">
        <CalendarRange className="h-4 w-4 mt-0.5 text-primary" />
        <div>
          <div className="font-medium text-foreground">How locking works</div>
          <p className="mt-1"><b>Open</b>: free posting. <b>Soft closed</b>: warns but allows. <b>Closed</b>: backend rejects new journals/invoices in that month.</p>
        </div>
      </CardContent></Card>

      <ResponsiveTable
        rows={rows}
        rowKey={(r) => String(r.month)}
        columns={[
          { key: "month", header: "Month", cell: (r) => <span className="font-medium">{r.label} {year}</span> },
          { key: "status", header: "Status", cell: (r) => (
            <Badge variant={r.status === "closed" ? "destructive" : r.status === "soft_closed" ? "outline" : "secondary"} className="capitalize">
              {r.status === "closed" && <Lock className="h-3 w-3 mr-1 inline" />}
              {r.status === "open" && <LockOpen className="h-3 w-3 mr-1 inline" />}
              {r.status.replace(/_/g, " ")}
            </Badge>
          ) },
          { key: "closed_at", header: "Closed On", cell: (r) => r.closed_at ? new Date(r.closed_at).toLocaleDateString() : <span className="text-muted-foreground">—</span> },
          { key: "actions", header: "Actions", cell: (r) => (
            <div className="flex gap-1 flex-wrap">
              {r.status !== "open" && <Button size="sm" variant="outline" onClick={() => setStatus.mutate({ month: r.month, status: "open" })}>Open</Button>}
              {r.status !== "soft_closed" && <Button size="sm" variant="outline" onClick={() => setStatus.mutate({ month: r.month, status: "soft_closed" })}>Soft Close</Button>}
              {r.status !== "closed" && <Button size="sm" variant="destructive" onClick={() => { if (confirm(`Lock ${r.label} ${year}? Postings into this month will be blocked.`)) setStatus.mutate({ month: r.month, status: "closed" }); }}>Lock</Button>}
            </div>
          ) },
        ]}
        primaryColumn="month"
      />
    </div>
  );
}
