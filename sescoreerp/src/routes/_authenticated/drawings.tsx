import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { DRAWING_DISCIPLINES, DRAWING_STAGE_CATEGORIES } from "@/lib/design-flow-spec";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { ResponsiveTable } from "@/components/responsive-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus, FileText, RotateCw, ExternalLink } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/drawings")({ component: DrawingsPage });

type Form = {
  project_id: string;
  drawing_no: string;
  title: string;
  discipline: string;
  stage_category: string;
  current_revision: string;
  status: string;
  issued_date: string;
  received_date: string;
  remarks: string;
  file_url: string;
};

const empty: Form = {
  project_id: "",
  drawing_no: "",
  title: "",
  discipline: "Fire Protection (General)",
  stage_category: "shop",
  current_revision: "R0",
  status: "for_construction",
  issued_date: "",
  received_date: "",
  remarks: "",
  file_url: "",
};

async function uploadDrawingFile(file: File, folder: string): Promise<string> {
  const safe = file.name.replace(/[^a-zA-Z0-9.\-]+/g, "_");
  const path = `${folder}/${Date.now()}-${safe}`;
  const { error } = await supabase.storage.from("documents").upload(path, file, { upsert: false });
  if (error) throw error;
  return path;
}

async function openSignedDrawing(pathOrUrl: string) {
  if (/^https?:\/\//i.test(pathOrUrl)) {
    window.open(pathOrUrl, "_blank", "noopener,noreferrer");
    return;
  }
  const { data, error } = await supabase.storage.from("documents").createSignedUrl(pathOrUrl, 3600);
  if (error || !data?.signedUrl) {
    toast.error(error?.message ?? "Could not open drawing file");
    return;
  }
  window.open(data.signedUrl, "_blank", "noopener,noreferrer");
}

function DrawingsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [revOpen, setRevOpen] = useState<any>(null);
  const [form, setForm] = useState<Form>(empty);
  const [newRev, setNewRev] = useState({ revision: "", issued_date: "", changes: "", file_url: "" });
  const [stageFilter, setStageFilter] = useState<string>("all");
  const [uploading, setUploading] = useState(false);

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
      const { error } = await (supabase as any).from("drawing_register").insert({
        project_id: f.project_id,
        drawing_no: f.drawing_no.trim(),
        title: f.title.trim(),
        discipline: f.discipline,
        stage_category: f.stage_category || "for_construction",
        current_revision: f.current_revision,
        status: f.status,
        issued_date: f.issued_date || null,
        received_date: f.received_date || null,
        remarks: f.remarks || null,
        file_url: f.file_url || null,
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
        drawing_id: revOpen.id,
        revision: newRev.revision.trim(),
        issued_date: newRev.issued_date || null,
        changes: newRev.changes || null,
        file_url: newRev.file_url || null,
      });
      if (e1) throw e1;
      await supabase.from("drawing_register").update({
        current_revision: newRev.revision.trim(),
        issued_date: newRev.issued_date || null,
        ...(newRev.file_url ? { file_url: newRev.file_url } : {}),
      }).eq("id", revOpen.id);
    },
    onSuccess: () => {
      toast.success("Revision added");
      setNewRev({ revision: "", issued_date: "", changes: "", file_url: "" });
      qc.invalidateQueries({ queryKey: ["drawing-revs", revOpen?.id] });
      qc.invalidateQueries({ queryKey: ["drawings"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const filtered = (data as any[]).filter((r) =>
    stageFilter === "all" ? true : (r.stage_category ?? "for_construction") === stageFilter,
  );

  const stageLabel = (val: string | null) =>
    DRAWING_STAGE_CATEGORIES.find((c) => c.value === val)?.label ?? (val ?? "—");

  return (
    <div className="space-y-4">
      <PageHeader
        title="Drawing Register"
        subtitle="Manage tender, preliminary, statutory FSPA, shop, coordinated & as-built drawings across disciplines."
        action={<Button onClick={() => { setForm(empty); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />Add drawing</Button>}
      />

      <div className="flex flex-wrap gap-2 items-center">
        <Select value={stageFilter} onValueChange={setStageFilter}>
          <SelectTrigger className="w-60"><SelectValue placeholder="All drawing stages" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All drawing stages</SelectItem>
            {DRAWING_STAGE_CATEGORIES.map((c) => (
              <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <ResponsiveTable
        rows={filtered}
        rowKey={(r) => r.id}
        empty={isLoading ? "Loading…" : "No drawings."}
        columns={[
          { key: "no", header: "Drawing #", cell: (r) => <span className="font-mono text-xs">{r.drawing_no}</span> },
          {
            key: "title",
            header: "Title",
            cell: (r) => (
              <div>
                <div className="font-medium">{r.title}</div>
                <div className="text-xs text-muted-foreground">{r.projects?.name} · {r.discipline ?? "—"}</div>
              </div>
            ),
          },
          { key: "stage", header: "Design Stage", cell: (r) => <Badge variant="secondary" className="text-[11px]">{stageLabel(r.stage_category)}</Badge>, hideOnMobile: true },
          { key: "rev", header: "Rev", cell: (r) => <Badge variant="outline" className="font-mono">{r.current_revision}</Badge> },
          { key: "status", header: "Status", cell: (r) => <Badge variant="outline" className="capitalize">{r.status.replace(/_/g, " ")}</Badge>, hideOnMobile: true },
          { key: "issued", header: "Issued", cell: (r) => r.issued_date ?? "—", hideOnMobile: true },
          {
            key: "act",
            header: "",
            cell: (r) => (
              <div className="flex items-center gap-1">
                {r.file_url && (
                  <Button size="sm" variant="ghost" onClick={() => openSignedDrawing(r.file_url)}>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={() => setRevOpen(r)}>
                  <RotateCw className="h-3 w-3 mr-1" />Revs
                </Button>
              </div>
            ),
          },
        ]}
      />

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>Add Drawing</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div>
              <Label>Project *</Label>
              <Select value={form.project_id} onValueChange={(v) => setForm({ ...form, project_id: v })}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>{(projects as any[]).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Drawing # *</Label><Input value={form.drawing_no} onChange={(e) => setForm({ ...form, drawing_no: e.target.value })} placeholder="FP-SHP-001" /></div>
              <div>
                <Label>Discipline</Label>
                <Select value={form.discipline} onValueChange={(v) => setForm({ ...form, discipline: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {DRAWING_DISCIPLINES.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div><Label>Title *</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Design Flow Stage</Label>
                <Select value={form.stage_category} onValueChange={(v) => setForm({ ...form, stage_category: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {DRAWING_STAGE_CATEGORIES.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Status</Label>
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
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div><Label>Revision</Label><Input value={form.current_revision} onChange={(e) => setForm({ ...form, current_revision: e.target.value })} /></div>
              <div><Label>Issued</Label><Input type="date" value={form.issued_date} onChange={(e) => setForm({ ...form, issued_date: e.target.value })} /></div>
              <div><Label>Received</Label><Input type="date" value={form.received_date} onChange={(e) => setForm({ ...form, received_date: e.target.value })} /></div>
            </div>
            <div>
              <Label>Upload Drawing PDF / CAD</Label>
              <Input
                type="file"
                disabled={uploading}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setUploading(true);
                  try {
                    const p = await uploadDrawingFile(file, `drawings/${form.project_id || "general"}`);
                    setForm((s) => ({ ...s, file_url: p }));
                    toast.success("File uploaded");
                  } catch (err: any) {
                    toast.error(err?.message ?? "Upload failed");
                  } finally {
                    setUploading(false);
                  }
                }}
              />
              {form.file_url && <div className="text-[11px] text-muted-foreground mt-1 truncate">{form.file_url}</div>}
            </div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => create.mutate(form)} disabled={create.isPending || uploading}>Save</Button>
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
              <Input
                type="file"
                disabled={uploading}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setUploading(true);
                  try {
                    const p = await uploadDrawingFile(file, `drawings/${revOpen?.project_id || "general"}/revs`);
                    setNewRev((s) => ({ ...s, file_url: p }));
                    toast.success("Revision file uploaded");
                  } catch (err: any) {
                    toast.error(err?.message ?? "Upload failed");
                  } finally {
                    setUploading(false);
                  }
                }}
              />
              <Button size="sm" onClick={() => addRev.mutate()} disabled={addRev.isPending || uploading}>Add</Button>
            </CardContent></Card>
            <div className="space-y-2">
              {(revisions as any[]).map((r) => (
                <div key={r.id} className="border rounded-md p-2 text-sm">
                  <div className="flex justify-between items-center">
                    <span className="font-mono font-semibold">{r.revision}</span>
                    <div className="flex items-center gap-2">
                      {r.file_url && (
                        <Button size="sm" variant="ghost" className="h-6 px-2" onClick={() => openSignedDrawing(r.file_url)}>
                          <ExternalLink className="h-3 w-3 mr-1" /> File
                        </Button>
                      )}
                      <span className="text-muted-foreground">{r.issued_date ?? "—"}</span>
                    </div>
                  </div>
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
