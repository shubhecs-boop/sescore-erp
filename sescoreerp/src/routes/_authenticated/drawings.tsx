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
import { Plus, FileText, RotateCw } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/drawings")({ component: DrawingsPage });

type Form = { project_id: string; drawing_no: string; title: string; discipline: string; current_revision: string; status: string; issued_date: string; received_date: string; remarks: string; };
const empty: Form = { project_id: "", drawing_no: "", title: "", discipline: "Structural", current_revision: "R0", status: "for_construction", issued_date: "", received_date: "", remarks: "" };

function DrawingsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [revOpen, setRevOpen] = useState<any>(null);
  const [form, setForm] = useState<Form>(empty);
  const [newRev, setNewRev] = useState({ revision: "", issued_date: "", changes: "" });

  const { data = [], isLoading } = useQuery({
    queryKey: ["drawings"],
    queryFn: async () => (await supabase.from("drawing_register").select("*,projects(name)").order("drawing_no").limit(500)).data ?? [],
  });
  const { data: projects = [] } = useQuery({
    queryKey: ["projects-min"],
    queryFn: async () => (await supabase.from("projects").select("id,name").order("name")).data ?? [],
  });
  const { data: revisions = [] } = useQuery({
    queryKey: ["drawing-revs", revOpen?.id],
    enabled: !!revOpen,
    queryFn: async () => (await supabase.from("drawing_revisions").select("*").eq("drawing_id", revOpen.id).order("issued_date", { ascending: false })).data ?? [],
  });

  const create = useMutation({
    mutationFn: async (f: Form) => {
      if (!f.drawing_no.trim() || !f.title.trim() || !f.project_id) throw new Error("Project, drawing # and title required");
      const { error } = await supabase.from("drawing_register").insert({
        project_id: f.project_id, drawing_no: f.drawing_no.trim(), title: f.title.trim(),
        discipline: f.discipline, current_revision: f.current_revision, status: f.status,
        issued_date: f.issued_date || null, received_date: f.received_date || null, remarks: f.remarks || null,
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Drawing added"); setOpen(false); setForm(empty); qc.invalidateQueries({ queryKey: ["drawings"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const addRev = useMutation({
    mutationFn: async () => {
      if (!newRev.revision.trim()) throw new Error("Revision required");
      const { error: e1 } = await supabase.from("drawing_revisions").insert({
        drawing_id: revOpen.id, revision: newRev.revision.trim(),
        issued_date: newRev.issued_date || null, changes: newRev.changes || null,
      });
      if (e1) throw e1;
      await supabase.from("drawing_register").update({ current_revision: newRev.revision.trim(), issued_date: newRev.issued_date || null }).eq("id", revOpen.id);
    },
    onSuccess: () => {
      toast.success("Revision added"); setNewRev({ revision: "", issued_date: "", changes: "" });
      qc.invalidateQueries({ queryKey: ["drawing-revs", revOpen?.id] });
      qc.invalidateQueries({ queryKey: ["drawings"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div>
      <PageHeader title="Drawing Register" subtitle="Manage drawing issues and revisions across disciplines."
        action={<Button onClick={() => { setForm(empty); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />Add drawing</Button>} />

      <ResponsiveTable rows={data as any[]} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No drawings."}
        columns={[
          { key: "no", header: "Drawing #", cell: (r) => <span className="font-mono text-xs">{r.drawing_no}</span> },
          { key: "title", header: "Title", cell: (r) => (
            <div><div className="font-medium">{r.title}</div>
              <div className="text-xs text-muted-foreground">{r.projects?.name} · {r.discipline ?? "—"}</div></div>
          )},
          { key: "rev", header: "Rev", cell: (r) => <Badge variant="outline" className="font-mono">{r.current_revision}</Badge> },
          { key: "status", header: "Status", cell: (r) => <Badge variant="outline" className="capitalize">{r.status.replace(/_/g," ")}</Badge>, hideOnMobile: true },
          { key: "issued", header: "Issued", cell: (r) => r.issued_date ?? "—", hideOnMobile: true },
          { key: "act", header: "", cell: (r) => (
            <Button size="sm" variant="outline" onClick={() => setRevOpen(r)}><RotateCw className="h-3 w-3 mr-1" />Revs</Button>
          )},
        ]} />

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>Add Drawing</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div><Label>Project *</Label>
              <Select value={form.project_id} onValueChange={(v) => setForm({ ...form, project_id: v })}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>{(projects as any[]).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Drawing # *</Label><Input value={form.drawing_no} onChange={(e) => setForm({ ...form, drawing_no: e.target.value })} placeholder="ST-FND-001" /></div>
              <div><Label>Discipline</Label>
                <Select value={form.discipline} onValueChange={(v) => setForm({ ...form, discipline: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["Architectural","Structural","MEP","HVAC","Electrical","Plumbing","Civil"].map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div><Label>Title *</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="grid grid-cols-3 gap-3">
              <div><Label>Revision</Label><Input value={form.current_revision} onChange={(e) => setForm({ ...form, current_revision: e.target.value })} /></div>
              <div><Label>Issued</Label><Input type="date" value={form.issued_date} onChange={(e) => setForm({ ...form, issued_date: e.target.value })} /></div>
              <div><Label>Received</Label><Input type="date" value={form.received_date} onChange={(e) => setForm({ ...form, received_date: e.target.value })} /></div>
            </div>
            <div><Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="for_construction">For Construction</SelectItem>
                  <SelectItem value="for_review">For Review</SelectItem>
                  <SelectItem value="superseded">Superseded</SelectItem>
                  <SelectItem value="as_built">As-Built</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => create.mutate(form)} disabled={create.isPending}>Save</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      <Drawer open={!!revOpen} onOpenChange={(o) => !o && setRevOpen(null)}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle><FileText className="h-4 w-4 inline mr-2" />Revisions — {revOpen?.drawing_no}</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <Card><CardContent className="p-3 space-y-2">
              <div className="text-sm font-medium">Add revision</div>
              <div className="grid grid-cols-2 gap-2">
                <Input placeholder="R1" value={newRev.revision} onChange={(e) => setNewRev({ ...newRev, revision: e.target.value })} />
                <Input type="date" value={newRev.issued_date} onChange={(e) => setNewRev({ ...newRev, issued_date: e.target.value })} />
              </div>
              <Input placeholder="Change description" value={newRev.changes} onChange={(e) => setNewRev({ ...newRev, changes: e.target.value })} />
              <Button size="sm" onClick={() => addRev.mutate()} disabled={addRev.isPending}>Add</Button>
            </CardContent></Card>
            <div className="space-y-2">
              {(revisions as any[]).map((r) => (
                <div key={r.id} className="border rounded-md p-2 text-sm">
                  <div className="flex justify-between"><span className="font-mono font-semibold">{r.revision}</span><span className="text-muted-foreground">{r.issued_date ?? "—"}</span></div>
                  {r.changes && <div className="text-xs text-muted-foreground mt-1">{r.changes}</div>}
                </div>
              ))}
              {!revisions.length && <div className="text-sm text-muted-foreground text-center py-4">No revisions yet.</div>}
            </div>
          </DrawerBody>
          <DrawerFooter><Button variant="outline" onClick={() => setRevOpen(null)}>Close</Button></DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
