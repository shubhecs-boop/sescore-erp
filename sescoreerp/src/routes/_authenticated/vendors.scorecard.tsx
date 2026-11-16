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
import { Plus, Award, Star } from "lucide-react";
import { toast } from "sonner";
import { RoleGate } from "@/components/role-gate";

export const Route = createFileRoute("/_authenticated/vendors/scorecard")({
  component: () => <RoleGate route="/vendors"><Page /></RoleGate>,
});

function Page() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ vendor_id: "", period: new Date().toISOString().slice(0,7), quality_score: 80, delivery_score: 80, price_score: 80, compliance_score: 80, remarks: "" });

  const { data: rows = [] } = useQuery({
    queryKey: ["vendor_scorecards"],
    queryFn: async () => {
      const { data, error } = await supabase.from("vendor_scorecards").select("*, vendors(name)").order("period", { ascending: false }).limit(500);
      if (error) throw error;
      return data ?? [];
    },
  });
  const { data: vendors = [] } = useQuery({ queryKey: ["vendors_min"], queryFn: async () => (await supabase.from("vendors").select("id,name").order("name")).data ?? [] });

  const stats = useMemo(() => {
    const total = rows.length;
    const avg = total ? rows.reduce((s: number, r: any) => s + Number(r.total_score || 0), 0) / total : 0;
    const top = rows.filter((r: any) => Number(r.total_score) >= 90).length;
    const poor = rows.filter((r: any) => Number(r.total_score) < 60).length;
    return { total, avg, top, poor };
  }, [rows]);

  const create = useMutation({
    mutationFn: async () => {
      if (!f.vendor_id) throw new Error("Select vendor");
      const total_score = (Number(f.quality_score) + Number(f.delivery_score) + Number(f.price_score) + Number(f.compliance_score)) / 4;
      const { error } = await supabase.from("vendor_scorecards").insert({ ...f, total_score } as any);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Saved"); setOpen(false); qc.invalidateQueries({ queryKey: ["vendor_scorecards"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <PageHeader title="Vendor Scorecard" subtitle="Periodic evaluation across quality, delivery, price, compliance" action={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4 mr-1" />New evaluation</Button>} />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi label="Evaluations" value={stats.total} icon={Award} />
        <Kpi label="Avg score" value={stats.avg.toFixed(1)} icon={Star} accent />
        <Kpi label="Top performers (≥90)" value={stats.top} />
        <Kpi label="Underperformers (<60)" value={stats.poor} />
      </div>
      <ResponsiveTable rows={rows} rowKey={(r: any) => r.id} columns={[
        { key: "vendor", header: "Vendor", cell: (r: any) => r.vendors?.name ?? "—" },
        { key: "period", header: "Period", cell: (r: any) => r.period },
        { key: "q", header: "Quality", cell: (r: any) => Number(r.quality_score).toFixed(0), hideOnMobile: true },
        { key: "d", header: "Delivery", cell: (r: any) => Number(r.delivery_score).toFixed(0), hideOnMobile: true },
        { key: "p", header: "Price", cell: (r: any) => Number(r.price_score).toFixed(0), hideOnMobile: true },
        { key: "c", header: "Compliance", cell: (r: any) => Number(r.compliance_score).toFixed(0), hideOnMobile: true },
        { key: "total", header: "Total", cell: (r: any) => {
          const v = Number(r.total_score);
          const tone = v >= 90 ? "default" : v >= 75 ? "secondary" : v >= 60 ? "outline" : "destructive";
          return <Badge variant={tone as any}>{v.toFixed(1)}</Badge>;
        }},
      ]} primaryColumn="vendor" empty="No evaluations yet" />

      <Drawer open={open} onOpenChange={setOpen}><DrawerContent>
        <DrawerHeader><DrawerTitle>New evaluation</DrawerTitle></DrawerHeader>
        <DrawerBody className="space-y-3">
          <div><Label>Vendor *</Label>
            <Select value={f.vendor_id} onValueChange={(v) => setF({ ...f, vendor_id: v })}>
              <SelectTrigger><SelectValue placeholder="Select vendor" /></SelectTrigger>
              <SelectContent>{vendors.map((v: any) => <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label>Period (YYYY-MM)</Label><Input value={f.period} onChange={(e) => setF({ ...f, period: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            {(["quality_score","delivery_score","price_score","compliance_score"] as const).map((k) => (
              <div key={k}><Label className="capitalize">{k.replace("_"," ")}</Label><Input type="number" min={0} max={100} value={(f as any)[k]} onChange={(e) => setF({ ...f, [k]: Number(e.target.value) } as any)} /></div>
            ))}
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
