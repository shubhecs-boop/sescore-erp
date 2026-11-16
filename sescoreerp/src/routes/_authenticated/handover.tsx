import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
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
import { Plus, ClipboardCheck, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/handover")({ component: HandoverPage });

const CATEGORIES = ["documents","drawings","keys","manuals","warranties","training","amc","clearances"];
type Form = { project_id: string; item: string; category: string; due_date: string; remarks: string; };
const empty: Form = { project_id: "", item: "", category: "documents", due_date: "", remarks: "" };

function HandoverPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(empty);
  const [projFilter, setProjFilter] = useState<string>("all");

  const { data = [], isLoading } = useQuery({
    queryKey: ["handover"],
    queryFn: async () => (await supabase.from("project_handover").select("*,projects(name)").order("created_at", { ascending: false }).limit(500)).data ?? [],
  });
  const { data: projects = [] } = useQuery({
    queryKey: ["projects-min"],
    queryFn: async () => (await supabase.from("projects").select("id,name").order("name")).data ?? [],
  });

  const create = useMutation({
    mutationFn: async (f: Form) => {
      if (!f.project_id || !f.item.trim()) throw new Error("Project and item required");
      const { error } = await supabase.from("project_handover").insert({
        project_id: f.project_id, item: f.item.trim(), category: f.category,
        due_date: f.due_date || null, remarks: f.remarks || null, status: "pending",
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Item added"); setOpen(false); setForm(empty); qc.invalidateQueries({ queryKey: ["handover"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const complete = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("project_handover").update({ status: "completed", completed_on: new Date().toISOString().slice(0,10) }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Marked completed"); qc.invalidateQueries({ queryKey: ["handover"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = (data as any[]).filter((r) => projFilter === "all" || r.project_id === projFilter);
  const done = rows.filter((r) => r.status === "completed").length;
  const pct = rows.length ? Math.round((done / rows.length) * 100) : 0;

  return (
    <div>
      <PageHeader title="Project Handover" subtitle="Snag-zero closure checklist for client handover."
        action={<Button onClick={() => { setForm(empty); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />Add item</Button>} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Kpi label="Total items" value={rows.length} />
        <Kpi label="Completed" value={done} />
        <Kpi label="Pending" value={rows.length - done} />
        <Kpi label="Progress" value={`${pct}%`} accent />
      </div>

      <div className="mb-3">
        <Select value={projFilter} onValueChange={setProjFilter}>
          <SelectTrigger className="w-56"><SelectValue placeholder="All projects" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All projects</SelectItem>
            {(projects as any[]).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <ResponsiveTable rows={rows} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No items."}
        columns={[
          { key: "item", header: "Item", cell: (r) => (
            <div><div className="font-medium">{r.item}</div><div className="text-xs text-muted-foreground">{r.projects?.name}</div></div>
          )},
          { key: "cat", header: "Category", cell: (r) => <Badge variant="outline" className="capitalize">{r.category}</Badge> },
          { key: "due", header: "Due", cell: (r) => r.due_date ?? "—", hideOnMobile: true },
          { key: "status", header: "Status", cell: (r) => <Badge variant="outline" className={r.status === "completed" ? "border-emerald-500/40 text-emerald-700" : ""}>{r.status}</Badge> },
          { key: "act", header: "", cell: (r) => r.status !== "completed" ? (
            <Button size="sm" variant="outline" onClick={() => complete.mutate(r.id)}><CheckCircle2 className="h-3 w-3 mr-1" />Done</Button>
          ) : <span className="text-xs text-muted-foreground">{r.completed_on}</span>},
        ]} />

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle><ClipboardCheck className="h-4 w-4 inline mr-2" />Handover item</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div><Label>Project *</Label>
              <Select value={form.project_id} onValueChange={(v) => setForm({ ...form, project_id: v })}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>{(projects as any[]).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Item *</Label><Input value={form.item} onChange={(e) => setForm({ ...form, item: e.target.value })} placeholder="As-built drawings, OC, lift AMC..." /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Category</Label>
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c} className="capitalize">{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label>Due date</Label><Input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></div>
            </div>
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
