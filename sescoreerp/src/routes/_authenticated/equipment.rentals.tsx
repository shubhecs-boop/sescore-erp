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
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus, Truck } from "lucide-react";
import { toast } from "sonner";
import { RoleGate } from "@/components/role-gate";

export const Route = createFileRoute("/_authenticated/equipment/rentals")({
  component: () => <RoleGate route="/equipment"><Page /></RoleGate>,
});

function Page() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const today = new Date().toISOString().slice(0,10);
  const [f, setF] = useState({ rental_no: "", vendor_id: "", equipment_desc: "", category: "", project_id: "", rate_per_day: "0", hire_from: today, hire_to: "", worked_days: "0", idle_days: "0", status: "active", remarks: "" });

  const { data: rows = [] } = useQuery({
    queryKey: ["equipment_rentals"],
    queryFn: async () => (await supabase.from("equipment_rentals").select("*, vendors(name), projects(name,project_code)").order("hire_from",{ ascending:false }).limit(500)).data ?? [],
  });
  const { data: vendors = [] } = useQuery({ queryKey: ["vendors_min"], queryFn: async () => (await supabase.from("vendors").select("id,name").order("name")).data ?? [] });
  const { data: projects = [] } = useQuery({ queryKey: ["projects_min"], queryFn: async () => (await supabase.from("projects").select("id,name,project_code").order("name")).data ?? [] });

  const stats = useMemo(() => {
    const active = rows.filter((r: any) => r.status === "active").length;
    const totalCost = rows.reduce((s: number, r: any) => s + Number(r.total_cost || 0), 0);
    const idle = rows.reduce((s: number, r: any) => s + Number(r.idle_days || 0), 0);
    const worked = rows.reduce((s: number, r: any) => s + Number(r.worked_days || 0), 0);
    const util = (worked + idle) > 0 ? (worked / (worked + idle)) * 100 : 0;
    return { active, totalCost, idle, util };
  }, [rows]);

  const create = useMutation({
    mutationFn: async () => {
      if (!f.rental_no || !f.equipment_desc) throw new Error("Rental # and equipment description required");
      const worked = Number(f.worked_days || 0);
      const rate = Number(f.rate_per_day || 0);
      const total = worked * rate;
      const { error } = await supabase.from("equipment_rentals").insert({
        rental_no: f.rental_no, vendor_id: f.vendor_id || null, equipment_desc: f.equipment_desc, category: f.category || null,
        project_id: f.project_id || null, rate_per_day: rate, hire_from: f.hire_from, hire_to: f.hire_to || null,
        worked_days: worked, idle_days: Number(f.idle_days || 0), total_cost: total, status: f.status, remarks: f.remarks || null,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Rental recorded"); setOpen(false); qc.invalidateQueries({ queryKey: ["equipment_rentals"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <PageHeader title="Equipment Rentals (Hire-In)" subtitle="Rented equipment with idle-time and utilization tracking" action={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4 mr-1" />New rental</Button>} />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi label="Active rentals" value={stats.active} icon={Truck} />
        <Kpi label="Total cost" value={`₹${(stats.totalCost/100000).toFixed(1)}L`} accent />
        <Kpi label="Idle days" value={stats.idle} />
        <Kpi label="Utilization" value={`${stats.util.toFixed(0)}%`} />
      </div>
      <ResponsiveTable rows={rows} rowKey={(r: any) => r.id} columns={[
        { key: "no", header: "Rental #", cell: (r: any) => <span className="font-medium">{r.rental_no}</span> },
        { key: "equip", header: "Equipment", cell: (r: any) => <div><div>{r.equipment_desc}</div><div className="text-xs text-muted-foreground">{r.category ?? ""}</div></div> },
        { key: "vendor", header: "Vendor", cell: (r: any) => r.vendors?.name ?? "—", hideOnMobile: true },
        { key: "project", header: "Project", cell: (r: any) => r.projects?.name ?? "—", hideOnMobile: true },
        { key: "period", header: "Period", cell: (r: any) => `${r.hire_from} → ${r.hire_to ?? "…"}`, hideOnMobile: true },
        { key: "days", header: "Worked / Idle", cell: (r: any) => `${r.worked_days}d / ${r.idle_days}d` },
        { key: "cost", header: "Cost", cell: (r: any) => `₹${Number(r.total_cost).toLocaleString("en-IN")}` },
        { key: "status", header: "Status", cell: (r: any) => <Badge variant={r.status==="active"?"default":"outline"} className="capitalize">{r.status}</Badge> },
      ]} primaryColumn="no" empty="No rentals" />

      <Drawer open={open} onOpenChange={setOpen}><DrawerContent>
        <DrawerHeader><DrawerTitle>New equipment rental</DrawerTitle></DrawerHeader>
        <DrawerBody className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Rental # *</Label><Input value={f.rental_no} onChange={(e) => setF({ ...f, rental_no: e.target.value })} /></div>
            <div><Label>Status</Label>
              <Select value={f.status} onValueChange={(v) => setF({ ...f, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{["active","off_hire","closed"].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div><Label>Equipment description *</Label><Input value={f.equipment_desc} onChange={(e) => setF({ ...f, equipment_desc: e.target.value })} placeholder="JCB 3DX, Excavator…" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Category</Label><Input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} /></div>
            <div><Label>Rate / day (₹)</Label><Input type="number" value={f.rate_per_day} onChange={(e) => setF({ ...f, rate_per_day: e.target.value })} /></div>
          </div>
          <div><Label>Vendor</Label>
            <Select value={f.vendor_id} onValueChange={(v) => setF({ ...f, vendor_id: v })}>
              <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
              <SelectContent>{vendors.map((v: any) => <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label>Project</Label>
            <Select value={f.project_id} onValueChange={(v) => setF({ ...f, project_id: v })}>
              <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
              <SelectContent>{projects.map((p: any) => <SelectItem key={p.id} value={p.id}>{p.project_code} — {p.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Hire from</Label><Input type="date" value={f.hire_from} onChange={(e) => setF({ ...f, hire_from: e.target.value })} /></div>
            <div><Label>Hire to</Label><Input type="date" value={f.hire_to} onChange={(e) => setF({ ...f, hire_to: e.target.value })} /></div>
            <div><Label>Worked days</Label><Input type="number" value={f.worked_days} onChange={(e) => setF({ ...f, worked_days: e.target.value })} /></div>
            <div><Label>Idle days</Label><Input type="number" value={f.idle_days} onChange={(e) => setF({ ...f, idle_days: e.target.value })} /></div>
          </div>
          <div><Label>Remarks</Label><Textarea rows={2} value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} /></div>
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
