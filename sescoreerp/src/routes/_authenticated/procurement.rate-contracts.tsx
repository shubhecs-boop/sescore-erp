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
import { Plus, FileSignature } from "lucide-react";
import { toast } from "sonner";
import { RoleGate } from "@/components/role-gate";

export const Route = createFileRoute("/_authenticated/procurement/rate-contracts")({
  component: () => <RoleGate route="/procurement"><Page /></RoleGate>,
});

function Page() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const today = new Date().toISOString().slice(0,10);
  const [f, setF] = useState({ contract_no: "", vendor_id: "", title: "", valid_from: today, valid_to: today, contract_value: "", status: "active", remarks: "" });

  const { data: rows = [] } = useQuery({
    queryKey: ["rate_contracts"],
    queryFn: async () => (await supabase.from("rate_contracts").select("*, vendors(name)").order("created_at",{ ascending:false }).limit(500)).data ?? [],
  });
  const { data: vendors = [] } = useQuery({ queryKey: ["vendors_min"], queryFn: async () => (await supabase.from("vendors").select("id,name").order("name")).data ?? [] });

  const totals = useMemo(() => {
    const value = rows.reduce((s: number, r: any) => s + Number(r.contract_value || 0), 0);
    const drawn = rows.reduce((s: number, r: any) => s + Number(r.drawn_amount || 0), 0);
    const active = rows.filter((r: any) => r.status === "active").length;
    return { value, drawn, active, util: value > 0 ? (drawn/value)*100 : 0 };
  }, [rows]);

  const create = useMutation({
    mutationFn: async () => {
      if (!f.contract_no || !f.vendor_id) throw new Error("Contract # and vendor required");
      const { error } = await supabase.from("rate_contracts").insert({ ...f, contract_value: Number(f.contract_value || 0) } as any);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Created"); setOpen(false); qc.invalidateQueries({ queryKey: ["rate_contracts"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <PageHeader title="Rate-Running Contracts" subtitle="Service contracts without fixed quantity — drawn down over time" action={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4 mr-1" />New contract</Button>} />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi label="Active contracts" value={totals.active} icon={FileSignature} />
        <Kpi label="Total value" value={`₹${(totals.value/100000).toFixed(1)}L`} accent />
        <Kpi label="Drawn" value={`₹${(totals.drawn/100000).toFixed(1)}L`} />
        <Kpi label="Utilization" value={`${totals.util.toFixed(0)}%`} />
      </div>
      <ResponsiveTable rows={rows} rowKey={(r: any) => r.id} columns={[
        { key: "no", header: "Contract #", cell: (r: any) => <span className="font-medium">{r.contract_no}</span> },
        { key: "vendor", header: "Vendor", cell: (r: any) => r.vendors?.name ?? "—" },
        { key: "title", header: "Title", cell: (r: any) => r.title ?? "—", hideOnMobile: true },
        { key: "period", header: "Validity", cell: (r: any) => `${r.valid_from} → ${r.valid_to}`, hideOnMobile: true },
        { key: "value", header: "Value", cell: (r: any) => `₹${Number(r.contract_value).toLocaleString("en-IN")}` },
        { key: "drawn", header: "Drawn", cell: (r: any) => `₹${Number(r.drawn_amount).toLocaleString("en-IN")}`, hideOnMobile: true },
        { key: "status", header: "Status", cell: (r: any) => <Badge variant={r.status==="active"?"default":"outline"} className="capitalize">{r.status}</Badge> },
      ]} primaryColumn="no" empty="No rate contracts" />

      <Drawer open={open} onOpenChange={setOpen}><DrawerContent>
        <DrawerHeader><DrawerTitle>New rate contract</DrawerTitle></DrawerHeader>
        <DrawerBody className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Contract # *</Label><Input value={f.contract_no} onChange={(e) => setF({ ...f, contract_no: e.target.value })} /></div>
            <div><Label>Status</Label>
              <Select value={f.status} onValueChange={(v) => setF({ ...f, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{["active","on_hold","closed","expired"].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div><Label>Vendor *</Label>
            <Select value={f.vendor_id} onValueChange={(v) => setF({ ...f, vendor_id: v })}>
              <SelectTrigger><SelectValue placeholder="Select vendor" /></SelectTrigger>
              <SelectContent>{vendors.map((v: any) => <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label>Title</Label><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Civil maintenance, security services" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Valid from</Label><Input type="date" value={f.valid_from} onChange={(e) => setF({ ...f, valid_from: e.target.value })} /></div>
            <div><Label>Valid to</Label><Input type="date" value={f.valid_to} onChange={(e) => setF({ ...f, valid_to: e.target.value })} /></div>
          </div>
          <div><Label>Contract value (₹)</Label><Input type="number" value={f.contract_value} onChange={(e) => setF({ ...f, contract_value: e.target.value })} /></div>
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
