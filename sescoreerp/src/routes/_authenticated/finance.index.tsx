import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ResponsiveTable } from "@/components/responsive-table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { IndianRupee, Receipt, TrendingUp, TrendingDown, Wallet, AlertTriangle } from "lucide-react";
import { format } from "date-fns";

export const Route = createFileRoute("/_authenticated/finance/")({ component: FinancePage });

function FinancePage() {
  const { data: kpis } = useQuery({
    queryKey: ["finance-kpis"],
    queryFn: async () => {
      const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
      const todayISO = new Date().toISOString().slice(0, 10);
      const [inv, gst, ra, cf] = await Promise.all([
        supabase.from("invoices").select("total,paid_amount,retention,status,due_date"),
        supabase.from("gst_invoices").select("total,invoice_date,status").gte("invoice_date", monthStart.toISOString().slice(0, 10)),
        supabase.from("ra_bills").select("amount,retention_amount,status"),
        supabase.from("cashflow_entries").select("inflow,outflow,entry_date").gte("entry_date", monthStart.toISOString().slice(0, 10)),
      ]);
      const invoices = (inv.data ?? []) as any[];
      const totalInvoiced = invoices.reduce((s, r) => s + Number(r.total ?? 0), 0);
      const totalPaid = invoices.reduce((s, r) => s + Number(r.paid_amount ?? 0), 0);
      const receivables = totalInvoiced - totalPaid;
      const retention = invoices.reduce((s, r) => s + Number(r.retention ?? 0), 0);
      const overdueRecv = invoices
        .filter((r) => r.due_date && r.due_date < todayISO && Number(r.paid_amount ?? 0) < Number(r.total ?? 0))
        .reduce((s, r) => s + (Number(r.total ?? 0) - Number(r.paid_amount ?? 0)), 0);
      const gstMtd = (gst.data ?? []).reduce((s: number, r: any) => s + Number(r.total ?? 0), 0);
      const raPending = ((ra.data ?? []) as any[]).filter((r) => r.status !== "paid").reduce((s, r) => s + Number(r.amount ?? 0), 0);
      const inflow = ((cf.data ?? []) as any[]).reduce((s, r) => s + Number(r.inflow ?? 0), 0);
      const outflow = ((cf.data ?? []) as any[]).reduce((s, r) => s + Number(r.outflow ?? 0), 0);
      return { totalInvoiced, totalPaid, receivables, retention, overdueRecv, gstMtd, raPending, inflow, outflow, net: inflow - outflow };
    },
  });

  const { data: invoices = [] } = useQuery({
    queryKey: ["invoices-recent"],
    queryFn: async () => (await supabase.from("invoices").select("id,invoice_no,invoice_date,total,paid_amount,status,due_date,clients(name),projects(name)").order("invoice_date", { ascending: false }).limit(15)).data ?? [],
  });

  const { data: raBills = [] } = useQuery({
    queryKey: ["ra-bills-recent"],
    queryFn: async () => (await supabase.from("ra_bills").select("id,bill_no,bill_date,amount,retention_amount,status,projects(name)").order("bill_date", { ascending: false }).limit(15)).data ?? [],
  });

  const { data: cashflow = [] } = useQuery({
    queryKey: ["cashflow-recent"],
    queryFn: async () => (await supabase.from("cashflow_entries").select("*,projects(name)").order("entry_date", { ascending: false }).limit(20)).data ?? [],
  });

  return (
    <div>
      <PageHeader title="Finance & Compliance" subtitle="Receivables, GST, RA bills, retention and cashflow." />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Kpi label="Invoiced" value={fmt(kpis?.totalInvoiced)} icon={Receipt} />
        <Kpi label="Receivables" value={fmt(kpis?.receivables)} icon={IndianRupee} accent />
        <Kpi label="Overdue" value={fmt(kpis?.overdueRecv)} icon={AlertTriangle} warn={(kpis?.overdueRecv ?? 0) > 0} />
        <Kpi label="Retention held" value={fmt(kpis?.retention)} icon={Wallet} />
        <Kpi label="GST (MTD)" value={fmt(kpis?.gstMtd)} icon={Receipt} />
        <Kpi label="RA pending" value={fmt(kpis?.raPending)} icon={Receipt} />
        <Kpi label="Inflow (MTD)" value={fmt(kpis?.inflow)} icon={TrendingUp} />
        <Kpi label="Outflow (MTD)" value={fmt(kpis?.outflow)} icon={TrendingDown} />
      </div>

      <Tabs defaultValue="invoices">
        <TabsList>
          <TabsTrigger value="invoices">Invoices</TabsTrigger>
          <TabsTrigger value="ra">RA Bills</TabsTrigger>
          <TabsTrigger value="cf">Cashflow</TabsTrigger>
        </TabsList>
        <TabsContent value="invoices" className="mt-4">
          <ResponsiveTable rows={invoices as any[]} rowKey={(r) => r.id} empty="No invoices." columns={[
            { key: "no", header: "Invoice #", cell: (r) => <span className="font-mono text-xs">{r.invoice_no ?? r.id.slice(0, 8)}</span> },
            { key: "client", header: "Client", cell: (r) => <div><div className="font-medium">{r.clients?.name ?? "—"}</div><div className="text-xs text-muted-foreground">{r.projects?.name ?? ""}</div></div> },
            { key: "date", header: "Date", cell: (r) => r.invoice_date, hideOnMobile: true },
            { key: "total", header: "Total", cell: (r) => <span className="font-mono">₹{Number(r.total ?? 0).toLocaleString("en-IN")}</span> },
            { key: "paid", header: "Paid", cell: (r) => <span className="font-mono text-emerald-700">₹{Number(r.paid_amount ?? 0).toLocaleString("en-IN")}</span>, hideOnMobile: true },
            { key: "status", header: "Status", cell: (r) => <Badge variant="outline" className="capitalize">{r.status}</Badge> },
          ]} />
        </TabsContent>
        <TabsContent value="ra" className="mt-4">
          <ResponsiveTable rows={raBills as any[]} rowKey={(r) => r.id} empty="No RA bills." columns={[
            { key: "no", header: "Bill #", cell: (r) => <span className="font-mono text-xs">{r.bill_no}</span> },
            { key: "project", header: "Project", cell: (r) => r.projects?.name ?? "—" },
            { key: "date", header: "Date", cell: (r) => r.bill_date, hideOnMobile: true },
            { key: "amt", header: "Amount", cell: (r) => <span className="font-mono">₹{Number(r.amount ?? 0).toLocaleString("en-IN")}</span> },
            { key: "ret", header: "Retention", cell: (r) => <span className="font-mono text-xs">₹{Number(r.retention_amount ?? 0).toLocaleString("en-IN")}</span>, hideOnMobile: true },
            { key: "status", header: "Status", cell: (r) => <Badge variant="outline" className="capitalize">{r.status}</Badge> },
          ]} />
        </TabsContent>
        <TabsContent value="cf" className="mt-4">
          <ResponsiveTable rows={cashflow as any[]} rowKey={(r) => r.id} empty="No cashflow entries." columns={[
            { key: "date", header: "Date", cell: (r) => r.entry_date },
            { key: "cat", header: "Category", cell: (r) => <Badge variant="outline" className="capitalize">{r.category}</Badge> },
            { key: "project", header: "Project", cell: (r) => r.projects?.name ?? "—", hideOnMobile: true },
            { key: "in", header: "Inflow", cell: (r) => Number(r.inflow ?? 0) > 0 ? <span className="font-mono text-emerald-700">₹{Number(r.inflow).toLocaleString("en-IN")}</span> : "—" },
            { key: "out", header: "Outflow", cell: (r) => Number(r.outflow ?? 0) > 0 ? <span className="font-mono text-red-700">₹{Number(r.outflow).toLocaleString("en-IN")}</span> : "—" },
            { key: "desc", header: "Description", cell: (r) => <span className="text-xs">{r.description ?? "—"}</span>, hideOnMobile: true },
          ]} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function fmt(n?: number) {
  if (!n && n !== 0) return "—";
  if (Math.abs(n) >= 10000000) return `₹${(n / 10000000).toFixed(2)}Cr`;
  if (Math.abs(n) >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  return `₹${n.toLocaleString("en-IN")}`;
}

function Kpi({ label, value, icon: Icon, accent, warn }: any) {
  return (
    <Card className={accent ? "border-primary/30 bg-primary/5" : warn ? "border-amber-500/40 bg-amber-500/5" : ""}>
      <CardContent className="p-3 flex items-center justify-between">
        <div><div className="text-xs text-muted-foreground">{label}</div><div className="text-xl font-bold mt-0.5">{value}</div></div>
        <Icon className="h-5 w-5 text-muted-foreground" />
      </CardContent>
    </Card>
  );
}
