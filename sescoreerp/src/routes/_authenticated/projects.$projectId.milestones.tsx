import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/projects/$projectId/milestones")({ component: MilestonesPage });

const STATUSES = ["pending", "in_progress", "completed", "delayed"] as const;

function MilestonesPage() {
  const { projectId } = Route.useParams();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<any>(null);

  const { data: milestones = [] } = useQuery({
    queryKey: ["milestones", projectId],
    queryFn: async () => (await supabase.from("project_milestones").select("*").eq("project_id", projectId).order("sort_order").order("target_date")).data ?? [],
  });

  const totalWeight = (milestones as any[]).reduce((s, m) => s + Number(m.weightage_pct || 0), 0);

  const save = useMutation({
    mutationFn: async () => {
      if (!edit.name) throw new Error("Name required");
      const payload = { ...edit, project_id: projectId };
      const { id, ...p } = payload;
      const { error } = id ? await supabase.from("project_milestones").update(p).eq("id", id) : await supabase.from("project_milestones").insert(p);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Saved"); setOpen(false); qc.invalidateQueries({ queryKey: ["milestones", projectId] }); qc.invalidateQueries({ queryKey: ["project", projectId] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("project_milestones").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { toast.success("Deleted"); qc.invalidateQueries({ queryKey: ["milestones", projectId] }); qc.invalidateQueries({ queryKey: ["project", projectId] }); },
  });

  const updatePct = useMutation({
    mutationFn: async ({ id, pct }: { id: string; pct: number }) => {
      const status = pct >= 100 ? "completed" : pct > 0 ? "in_progress" : "pending";
      const { error } = await supabase.from("project_milestones").update({ completion_pct: pct, status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["milestones", projectId] }); qc.invalidateQueries({ queryKey: ["project", projectId] }); },
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <div className="text-sm text-muted-foreground">Total weightage: <span className={totalWeight === 100 ? "text-green-600 font-semibold" : "text-amber-600 font-semibold"}>{totalWeight}%</span> {totalWeight !== 100 && "(should be 100%)"}</div>
        <Button size="sm" onClick={() => { setEdit({ name: "", weightage_pct: 0, completion_pct: 0, status: "pending" }); setOpen(true); }}>
          <Plus className="h-4 w-4 mr-1" /> Add Milestone
        </Button>
      </div>

      <div className="space-y-2">
        {(milestones as any[]).map((m) => (
          <Card key={m.id}>
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 cursor-pointer" onClick={() => { setEdit(m); setOpen(true); }}>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{m.name}</span>
                    <Badge variant="outline" className="capitalize">{m.status?.replace("_", " ")}</Badge>
                    <Badge variant="secondary">Weight {m.weightage_pct}%</Badge>
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">Target: {m.target_date ?? "—"}</div>
                </div>
                <Button size="icon" variant="ghost" onClick={() => del.mutate(m.id)}><Trash2 className="h-4 w-4" /></Button>
              </div>
              <div className="mt-3 flex items-center gap-3">
                <Progress value={Number(m.completion_pct)} className="h-2 flex-1" />
                <Input type="number" min={0} max={100} value={m.completion_pct} className="w-20 h-8"
                  onChange={(e) => updatePct.mutate({ id: m.id, pct: Math.min(100, Math.max(0, Number(e.target.value))) })} />
                <span className="text-sm font-mono w-10">%</span>
              </div>
            </CardContent>
          </Card>
        ))}
        {!milestones.length && <div className="text-center text-muted-foreground py-12">No milestones yet.</div>}
      </div>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>{edit?.id ? "Edit" : "New"} Milestone</DrawerTitle></DrawerHeader>
          <DrawerBody>
            {edit && (
              <div className="space-y-3">
                <div><Label>Name *</Label><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Target Date</Label><Input type="date" value={edit.target_date ?? ""} onChange={(e) => setEdit({ ...edit, target_date: e.target.value })} /></div>
                  <div><Label>Weightage %</Label><Input type="number" value={edit.weightage_pct} onChange={(e) => setEdit({ ...edit, weightage_pct: Number(e.target.value) })} /></div>
                  <div><Label>Completion %</Label><Input type="number" value={edit.completion_pct} onChange={(e) => setEdit({ ...edit, completion_pct: Number(e.target.value) })} /></div>
                  <div>
                    <Label>Status</Label>
                    <select className="w-full h-9 rounded-md border bg-background px-2" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
                      {STATUSES.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                </div>
                <div><Label>Notes</Label><textarea className="w-full min-h-20 rounded-md border bg-background p-2" value={edit.notes ?? ""} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></div>
              </div>
            )}
          </DrawerBody>
          <DrawerFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>Save</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
