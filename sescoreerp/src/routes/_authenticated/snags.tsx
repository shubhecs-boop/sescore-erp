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
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus, ListChecks, AlertCircle, Clock, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/snags")({ component: SnagsPage });

type Form = {
  project_id: string; title: string; description: string;
  location: string; trade: string; priority: string; target_date: string;
};
const empty: Form = { project_id: "", title: "", description: "", location: "", trade: "", priority: "medium", target_date: "" };

function SnagsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(empty);
  const [filter, setFilter] = useState<string>("all");

  const { data = [], isLoading } = useQuery({
    queryKey: ["snags"],
    queryFn: async () => (await supabase.from("snag_items").select("*,projects(name)").order("raised_on", { ascending: false }).limit(500)).data ?? [],
  });
  const { data: projects = [] } = useQuery({
    queryKey: ["projects-min"],
    queryFn: async () => (await supabase.from("projects").select("id,name").order("name")).data ?? [],
  });

  const create = useMutation({
    mutationFn: async (f: Form) => {
      if (!f.title.trim()) throw new Error("Title required");
      if (!f.project_id) throw new Error("Project required");
      const snag_no = `SNAG-${Date.now().toString().slice(-8)}`;
      const { error } = await supabase.from("snag_items").insert({
        snag_no, title: f.title.trim(), description: f.description || null,
        location: f.location || null, trade: f.trade || null,
        priority: f.priority, project_id: f.project_id,
        target_date: f.target_date || null, status: "open",
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Snag raised"); setOpen(false); setForm(empty); qc.invalidateQueries({ queryKey: ["snags"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const close = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("snag_items").update({ status: "closed", closed_on: new Date().toISOString().slice(0,10) }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Snag closed"); qc.invalidateQueries({ queryKey: ["snags"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = (data as any[]).filter((r) => filter === "all" || r.status === filter);
  const k = (s: string) => (data as any[]).filter((r) => r.status === s).length;

  return (
    <div>
      <PageHeader title="Snag / Punch List" subtitle="Track defects and pending site items through to closure."
        action={<Button onClick={() => { setForm(empty); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />New snag</Button>} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Kpi label="Total" value={data.length} icon={ListChecks} />
        <Kpi label="Open" value={k("open")} icon={AlertCircle} />
        <Kpi label="In progress" value={k("in_progress")} icon={Clock} />
        <Kpi label="Closed" value={k("closed")} icon={CheckCircle2} accent />
      </div>

      <div className="mb-3">
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="open">Open</SelectItem>
            <SelectItem value="in_progress">In progress</SelectItem>
            <SelectItem value="closed">Closed</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <ResponsiveTable rows={rows} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No snags."}
        columns={[
          { key: "no", header: "Snag #", cell: (r) => <span className="font-mono text-xs">{r.snag_no}</span> },
          { key: "title", header: "Title", cell: (r) => (
            <div><div className="font-medium">{r.title}</div>
              <div className="text-xs text-muted-foreground">{r.projects?.name} {r.location ? `· ${r.location}` : ""}</div></div>
          )},
          { key: "trade", header: "Trade", cell: (r) => r.trade ?? "—", hideOnMobile: true },
          { key: "pri", header: "Priority", cell: (r) => <Badge variant="outline" className="capitalize">{r.priority}</Badge> },
          { key: "target", header: "Target", cell: (r) => r.target_date ?? "—", hideOnMobile: true },
          { key: "status", header: "Status", cell: (r) => <Badge variant="outline" className="capitalize">{r.status.replace("_"," ")}</Badge> },
          { key: "act", header: "", cell: (r) => r.status !== "closed" ? (
            <Button size="sm" variant="outline" onClick={() => close.mutate(r.id)}>Close</Button>
          ) : null },
        ]} />

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>New Snag</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div><Label>Project *</Label>
              <Select value={form.project_id} onValueChange={(v) => setForm({ ...form, project_id: v })}>
                <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
                <SelectContent>{(projects as any[]).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Title *</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div><Label>Description</Label><Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Location</Label><Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Block-A / L3" /></div>
              <div><Label>Trade</Label><Input value={form.trade} onChange={(e) => setForm({ ...form, trade: e.target.value })} placeholder="Electrical / Civil" /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Priority</Label>
                <Select value={form.priority} onValueChange={(v) => setForm({ ...form, priority: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem><SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem><SelectItem value="critical">Critical</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Target date</Label><Input type="date" value={form.target_date} onChange={(e) => setForm({ ...form, target_date: e.target.value })} /></div>
            </div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => create.mutate(form)} disabled={create.isPending}>Raise snag</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function Kpi({ label, value, icon: Icon, accent }: { label: string; value: React.ReactNode; icon: React.ComponentType<{ className?: string }>; accent?: boolean }) {
  return (
    <Card className={accent ? "border-primary/30 bg-primary/5" : ""}>
      <CardContent className="p-3 flex items-center justify-between">
        <div><div className="text-xs text-muted-foreground">{label}</div><div className="text-xl font-bold mt-0.5">{value}</div></div>
        <Icon className="h-5 w-5 text-muted-foreground" />
      </CardContent>
    </Card>
  );
}
