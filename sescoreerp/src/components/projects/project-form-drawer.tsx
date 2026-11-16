import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle, DrawerDescription } from "@/components/detail-drawer";
import { useCompanySetup } from "@/lib/company-modules";
import { PROJECT_STATUSES } from "@/lib/project-dashboard";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ClientPoUpload, matchClientId } from "@/components/crm/client-po-upload";

export type ProjectFormValue = {
  id?: string;
  name: string;
  project_code: string;
  client_id: string | null;
  status: string;
  contract_value: number | string;
  start_date: string;
  end_date: string;
  location: string;
  project_manager_id: string | null;
  tender_id: string | null;
  progress_pct?: number | string;
};

const EMPTY: ProjectFormValue = {
  name: "", project_code: "", client_id: null, status: "planning", contract_value: "",
  start_date: "", end_date: "", location: "", project_manager_id: null, tender_id: null, progress_pct: 0,
};

const NONE = "__none__";

/** Create / edit a project. Pass `project` to edit; omit to create. */
export function ProjectFormDrawer({ open, onOpenChange, project, onSaved }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  project?: any | null;
  onSaved?: (id: string) => void;
}) {
  const qc = useQueryClient();
  const { company_id } = useCompanySetup();
  const [f, setF] = useState<ProjectFormValue>(EMPTY);
  const [poPath, setPoPath] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPoPath(null);
    setF(project ? {
      id: project.id,
      name: project.name ?? "",
      project_code: project.project_code ?? "",
      client_id: project.client_id ?? null,
      status: project.status ?? "planning",
      contract_value: project.contract_value ?? "",
      start_date: project.start_date ?? "",
      end_date: project.end_date ?? "",
      location: project.location ?? "",
      project_manager_id: project.project_manager_id ?? null,
      tender_id: project.tender_id ?? null,
      progress_pct: project.progress_pct ?? 0,
    } : { ...EMPTY, project_code: `PRJ-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}` });
  }, [open, project]);

  const { data: clients = [] } = useQuery({
    queryKey: ["clients-min"],
    queryFn: async () => (await supabase.from("clients").select("id,name").order("name")).data ?? [],
    enabled: open,
  });
  const { data: managers = [] } = useQuery({
    queryKey: ["profiles-pm"],
    queryFn: async () => (await supabase.from("profiles").select("id,full_name,designation").order("full_name")).data ?? [],
    enabled: open,
  });
  const { data: tenders = [] } = useQuery({
    queryKey: ["tenders-awarded-min"],
    queryFn: async () => (await supabase.from("tenders").select("id,title,tender_no,status").in("status", ["awarded", "won"] as any).order("created_at", { ascending: false }).limit(100)).data ?? [],
    enabled: open,
  });

  const set = <K extends keyof ProjectFormValue>(k: K, v: ProjectFormValue[K]) => setF((s) => ({ ...s, [k]: v }));

  const save = useMutation({
    mutationFn: async () => {
      if (!f.name.trim()) throw new Error("Project name is required");
      if (f.start_date && f.end_date && f.end_date < f.start_date) throw new Error("End date must be after start date");
      const payload: any = {
        name: f.name.trim(),
        project_code: f.project_code.trim() || null,
        client_id: f.client_id || null,
        status: f.status,
        contract_value: f.contract_value === "" ? null : Number(f.contract_value),
        start_date: f.start_date || null,
        end_date: f.end_date || null,
        location: f.location.trim() || null,
        project_manager_id: f.project_manager_id || null,
        tender_id: f.tender_id || null,
        progress_pct: Math.max(0, Math.min(100, Number(f.progress_pct ?? 0))),
      };
      if (f.id) {
        const { error } = await supabase.from("projects").update(payload).eq("id", f.id);
        if (error) throw error;
        return f.id;
      }
      if (company_id) payload.company_id = company_id;
      const { data, error } = await supabase.from("projects").insert(payload).select("id").single();
      if (error) throw error;
      // Keep the uploaded client PO with the project in the document register.
      if (poPath) {
        await supabase.from("documents").insert({ title: `Client PO — ${payload.name}`, module: "projects", reference_id: data.id, category: "Client PO", file_url: poPath, version: 1 } as any);
      }
      return data.id as string;
    },
    onSuccess: (id) => {
      toast.success(f.id ? "Project updated" : "Project created");
      qc.invalidateQueries({ queryKey: ["projects-list"] });
      qc.invalidateQueries({ queryKey: ["project", id] });
      qc.invalidateQueries({ queryKey: ["project-bundle", id] });
      onOpenChange(false);
      onSaved?.(id);
    },
    onError: (e: any) => toast.error(e.message ?? "Could not save project"),
  });

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent size="lg">
        <DrawerHeader>
          <DrawerTitle>{f.id ? "Edit project" : "Create project"}</DrawerTitle>
          <DrawerDescription>{f.id ? "Update commercial and schedule details." : "Set up a new site. Milestones, budgets and bills are added from the project page."}</DrawerDescription>
        </DrawerHeader>
        <DrawerBody className="space-y-4">
          <ClientPoUpload
            onExtracted={(po, path) => {
              setPoPath(path);
              setF((s) => ({
                ...s,
                name: s.name || po.title || (po.po_number ? `PO ${po.po_number}` : s.name),
                project_code: s.project_code || (po.po_number ? `PRJ-${po.po_number}` : s.project_code),
                contract_value: po.total_value ?? s.contract_value,
                start_date: po.start_date ?? po.po_date ?? s.start_date,
                end_date: po.end_date ?? s.end_date,
                location: s.location || po.site_address || s.location,
                client_id: s.client_id ?? matchClientId(clients as any[], po.client_name),
              }));
            }}
          />
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1.5">
              <Label>Project name *</Label>
              <Input value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Metro Rail Project Alpha" />
            </div>
            <div className="space-y-1.5">
              <Label>Project code</Label>
              <Input value={f.project_code} onChange={(e) => set("project_code", e.target.value)} className="font-mono" />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Client</Label>
              <Select value={f.client_id ?? NONE} onValueChange={(v) => set("client_id", v === NONE ? null : v)}>
                <SelectTrigger><SelectValue placeholder="Select client" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Internal / none</SelectItem>
                  {(clients as any[]).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={f.status} onValueChange={(v) => set("status", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PROJECT_STATUSES.map((s) => <SelectItem key={s} value={s} className="capitalize">{s.replace("_", " ")}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>Contract value (₹)</Label>
              <Input type="number" min={0} value={f.contract_value} onChange={(e) => set("contract_value", e.target.value)} placeholder="0" />
            </div>
            <div className="space-y-1.5">
              <Label>Start date</Label>
              <Input type="date" value={f.start_date} onChange={(e) => set("start_date", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Planned completion</Label>
              <Input type="date" value={f.end_date} onChange={(e) => set("end_date", e.target.value)} />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Location</Label>
              <Input value={f.location} onChange={(e) => set("location", e.target.value)} placeholder="City, State" />
            </div>
            <div className="space-y-1.5">
              <Label>Project manager</Label>
              <Select value={f.project_manager_id ?? NONE} onValueChange={(v) => set("project_manager_id", v === NONE ? null : v)}>
                <SelectTrigger><SelectValue placeholder="Assign PM" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Unassigned</SelectItem>
                  {(managers as any[]).map((m) => <SelectItem key={m.id} value={m.id}>{m.full_name ?? m.id.slice(0, 8)}{m.designation ? ` · ${m.designation}` : ""}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Linked tender (for BOQ)</Label>
              <Select value={f.tender_id ?? NONE} onValueChange={(v) => set("tender_id", v === NONE ? null : v)}>
                <SelectTrigger><SelectValue placeholder="Optional" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>None</SelectItem>
                  {(tenders as any[]).map((t) => <SelectItem key={t.id} value={t.id}>{t.tender_no ? `${t.tender_no} · ` : ""}{t.title}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {f.id && (
              <div className="space-y-1.5">
                <Label>Overall progress (%)</Label>
                <Input type="number" min={0} max={100} value={f.progress_pct ?? 0} onChange={(e) => set("progress_pct", e.target.value)} />
                <p className="text-[11px] text-muted-foreground">Leave at 0 to derive from weighted milestones.</p>
              </div>
            )}
          </div>
        </DrawerBody>
        <DrawerFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
            {f.id ? "Save changes" : "Create project"}
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
