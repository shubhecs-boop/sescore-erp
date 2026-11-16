import { createFileRoute } from "@tanstack/react-router";
import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { ResponsiveTable } from "@/components/responsive-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus, ClipboardCheck, AlertTriangle, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { RoleGate } from "@/components/role-gate";

export const Route = createFileRoute("/_authenticated/inventory/stock-count")({
  component: () => <RoleGate route="/inventory"><Page /></RoleGate>,
});

function Page() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const today = new Date().toISOString().slice(0,10);
  const [f, setF] = useState({ count_no: "", warehouse_id: "", count_date: today, count_type: "cycle", status: "draft", remarks: "" });

  const { data: rows = [] } = useQuery({
    queryKey: ["stock_counts"],
    queryFn: async () => (await supabase.from("stock_counts").select("*, stock_count_lines(variance,value_impact,approved)").order("count_date",{ ascending:false }).limit(500)).data ?? [],
  });
  const { data: warehouses = [] } = useQuery({ queryKey: ["wh_min"], queryFn: async () => (await supabase.from("warehouses").select("id,name").order("name")).data ?? [] });

  const stats = useMemo(() => {
    const open = rows.filter((r: any) => r.status !== "approved").length;
    const totalVar = rows.reduce((s: number, r: any) => s + (r.stock_count_lines ?? []).reduce((a: number, l: any) => a + Math.abs(Number(l.value_impact || 0)), 0), 0);
    return { total: rows.length, open, totalVar };
  }, [rows]);

  const approve = useMutation({
    mutationFn: async (id: string) => {
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase.from("stock_counts").update({ status: "approved", approved_by: user?.id, approved_at: new Date().toISOString() }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Approved"); qc.invalidateQueries({ queryKey: ["stock_counts"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const create = useMutation({
    mutationFn: async () => {
      if (!f.count_no) throw new Error("Count # required");
      const { error } = await supabase.from("stock_counts").insert({ ...f, warehouse_id: f.warehouse_id || null } as any);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Count created"); setOpen(false); qc.invalidateQueries({ queryKey: ["stock_counts"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <PageHeader title="Physical / Cycle Stock Count" subtitle="Stock counts with variance approval workflow" action={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4 mr-1" />New count</Button>} />
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <Kpi label="Total counts" value={stats.total} icon={ClipboardCheck} />
        <Kpi label="Pending approval" value={stats.open} icon={AlertTriangle} />
        <Kpi label="Variance impact" value={`₹${(stats.totalVar/100000).toFixed(2)}L`} accent />
      </div>
      <ResponsiveTable rows={rows} rowKey={(r: any) => r.id} columns={[
        { key: "no", header: "Count #", cell: (r: any) => <span className="font-medium">{r.count_no}</span> },
        { key: "date", header: "Date", cell: (r: any) => r.count_date },
        { key: "type", header: "Type", cell: (r: any) => <Badge variant="outline" className="capitalize">{r.count_type}</Badge>, hideOnMobile: true },
        { key: "lines", header: "Lines", cell: (r: any) => r.stock_count_lines?.length ?? 0, hideOnMobile: true },
        { key: "var", header: "Variance ₹", cell: (r: any) => `₹${(r.stock_count_lines ?? []).reduce((a: number, l: any) => a + Math.abs(Number(l.value_impact || 0)), 0).toLocaleString("en-IN")}` },
        { key: "status", header: "Status", cell: (r: any) => <Badge variant={r.status==="approved"?"default":"outline"} className="capitalize">{r.status}</Badge> },
        { key: "act", header: "", cell: (r: any) => r.status !== "approved" ? <Button size="sm" variant="outline" onClick={() => approve.mutate(r.id)}><CheckCircle2 className="h-4 w-4 mr-1" />Approve</Button> : null },
      ]} primaryColumn="no" empty="No counts" />

      <Drawer open={open} onOpenChange={setOpen}><DrawerContent>
        <DrawerHeader><DrawerTitle>New stock count</DrawerTitle></DrawerHeader>
        <DrawerBody className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Count # *</Label><Input value={f.count_no} onChange={(e) => setF({ ...f, count_no: e.target.value })} /></div>
            <div><Label>Date</Label><Input type="date" value={f.count_date} onChange={(e) => setF({ ...f, count_date: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Type</Label>
              <Select value={f.count_type} onValueChange={(v) => setF({ ...f, count_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{["cycle","physical","spot"].map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Warehouse</Label>
              <Select value={f.warehouse_id} onValueChange={(v) => setF({ ...f, warehouse_id: v })}>
                <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>{warehouses.map((w: any) => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div><Label>Remarks</Label><Input value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} /></div>
        </DrawerBody>
        <DrawerFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={() => create.mutate()} disabled={create.isPending}>Save</Button></DrawerFooter>
      </DrawerContent></Drawer>
    </div>
  );
}
function Kpi({ label, value, icon: Icon, accent }: any) {
  return <Card className={accent ? "border-primary/30 bg-primary/5" : ""}><CardContent className="p-3 flex items-center justify-between">
    <div><div className="text-xs text-muted-foreground">{label}</div><div className="text-2xl font-bold mt-0.5">{value}</div></div>{Icon && <Icon className="h-5 w-5 text-muted-foreground" />}
  </CardContent></Card>;
}
