import { createFileRoute } from "@tanstack/react-router";
import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { ResponsiveTable } from "@/components/responsive-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus, Hammer } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/bbs")({ component: BBSPage });

// Unit weight (kg/m) of standard rebar by diameter
const UNIT_WEIGHT: Record<string, number> = { "8": 0.395, "10": 0.617, "12": 0.888, "16": 1.578, "20": 2.466, "25": 3.853, "32": 6.313 };

type Form = { project_id: string; member: string; bar_mark: string; diameter_mm: string; shape_code: string; cut_length_mm: string; qty: string; remarks: string; };
const empty: Form = { project_id: "", member: "", bar_mark: "", diameter_mm: "12", shape_code: "", cut_length_mm: "", qty: "", remarks: "" };

function BBSPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(empty);
  const [projFilter, setProjFilter] = useState<string>("all");

  const { data = [], isLoading } = useQuery({
    queryKey: ["bbs"],
    queryFn: async () => (await supabase.from("bbs_entries").select("*,projects(name)").order("created_at", { ascending: false }).limit(1000)).data ?? [],
  });
  const { data: projects = [] } = useQuery({
    queryKey: ["projects-min"],
    queryFn: async () => (await supabase.from("projects").select("id,name").order("name")).data ?? [],
  });

  const create = useMutation({
    mutationFn: async (f: Form) => {
      if (!f.project_id || !f.member.trim() || !f.bar_mark.trim()) throw new Error("Project, member and bar mark required");
      const dia = Number(f.diameter_mm);
      const cut = Number(f.cut_length_mm);
      const qty = Number(f.qty);
      if (!dia || !cut || !qty) throw new Error("Diameter, cut length and qty must be > 0");
      const uw = UNIT_WEIGHT[String(dia)] ?? (dia * dia / 162);
      const { error } = await supabase.from("bbs_entries").insert({
        project_id: f.project_id, member: f.member.trim(), bar_mark: f.bar_mark.trim(),
        diameter_mm: dia, shape_code: f.shape_code || null,
        cut_length_mm: cut, qty, unit_weight_kg_per_m: uw, remarks: f.remarks || null,
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("BBS entry added"); setOpen(false); setForm(empty); qc.invalidateQueries({ queryKey: ["bbs"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = (data as any[]).filter((r) => projFilter === "all" || r.project_id === projFilter);
  const byDia = useMemo(() => {
    const m = new Map<number, number>();
    rows.forEach((r) => m.set(Number(r.diameter_mm), (m.get(Number(r.diameter_mm)) ?? 0) + Number(r.total_weight_kg ?? 0)));
    return Array.from(m.entries()).sort((a,b) => a[0] - b[0]);
  }, [rows]);
  const totalKg = byDia.reduce((s, [, w]) => s + w, 0);

  return (
    <div>
      <PageHeader title="Bar Bending Schedule" subtitle="Cut-length and weight summary for reinforcement."
        action={<Button onClick={() => { setForm(empty); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />Add entry</Button>} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Kpi label="Entries" value={rows.length} />
        <Kpi label="Total weight" value={`${totalKg.toFixed(0)} kg`} accent />
        <Kpi label="In tonnes" value={`${(totalKg/1000).toFixed(3)} T`} />
        <Kpi label="Diameters" value={byDia.length} />
      </div>

      <div className="mb-3 flex gap-2">
        <Select value={projFilter} onValueChange={setProjFilter}>
          <SelectTrigger className="w-56"><SelectValue placeholder="All projects" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All projects</SelectItem>
            {(projects as any[]).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {byDia.length > 0 && (
        <Card className="mb-4"><CardContent className="p-3">
          <div className="text-sm font-medium mb-2">Weight by diameter</div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
            {byDia.map(([d, w]) => (
              <div key={d} className="border rounded-md p-2 flex justify-between">
                <span className="font-mono">Ø{d}</span><span>{w.toFixed(0)} kg</span>
              </div>
            ))}
          </div>
        </CardContent></Card>
      )}

      <ResponsiveTable rows={rows} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No BBS entries."}
        columns={[
          { key: "mem", header: "Member", cell: (r) => <div className="font-medium">{r.member}</div> },
          { key: "mark", header: "Mark", cell: (r) => <span className="font-mono text-xs">{r.bar_mark}</span> },
          { key: "dia", header: "Ø (mm)", cell: (r) => <span className="font-mono">{r.diameter_mm}</span> },
          { key: "shape", header: "Shape", cell: (r) => r.shape_code ?? "—", hideOnMobile: true },
          { key: "cut", header: "Cut (mm)", cell: (r) => <span className="font-mono">{Number(r.cut_length_mm).toFixed(0)}</span>, hideOnMobile: true },
          { key: "qty", header: "Qty", cell: (r) => r.qty },
          { key: "wt", header: "Wt (kg)", cell: (r) => <span className="font-mono">{Number(r.total_weight_kg ?? 0).toFixed(2)}</span> },
        ]} />

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle><Hammer className="h-4 w-4 inline mr-2" />New BBS entry</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div><Label>Project *</Label>
              <Select value={form.project_id} onValueChange={(v) => setForm({ ...form, project_id: v })}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>{(projects as any[]).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Member *</Label><Input value={form.member} onChange={(e) => setForm({ ...form, member: e.target.value })} placeholder="Footing F1" /></div>
              <div><Label>Bar mark *</Label><Input value={form.bar_mark} onChange={(e) => setForm({ ...form, bar_mark: e.target.value })} placeholder="A1" /></div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div><Label>Ø mm *</Label>
                <Select value={form.diameter_mm} onValueChange={(v) => setForm({ ...form, diameter_mm: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.keys(UNIT_WEIGHT).map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Cut length mm *</Label><Input type="number" value={form.cut_length_mm} onChange={(e) => setForm({ ...form, cut_length_mm: e.target.value })} /></div>
              <div><Label>Qty *</Label><Input type="number" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} /></div>
            </div>
            <div><Label>Shape code</Label><Input value={form.shape_code} onChange={(e) => setForm({ ...form, shape_code: e.target.value })} placeholder="BS-8666 e.g. 00, 21" /></div>
            <div><Label>Remarks</Label><Input value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} /></div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => create.mutate(form)} disabled={create.isPending}>Save</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function Kpi({ label, value, accent }: { label: string; value: React.ReactNode; accent?: boolean }) {
  return (
    <Card className={accent ? "border-primary/30 bg-primary/5" : ""}>
      <CardContent className="p-3">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="text-xl font-bold mt-0.5">{value}</div>
      </CardContent>
    </Card>
  );
}
