import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger,
} from "@/components/ui/dialog";
import { Loader2, Plus, Trash2, ArrowUp, ArrowDown, Save, Workflow } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/workflow-designer")({
  component: WorkflowDesignerPage,
});

type Step = {
  role: string;
  label?: string;
  threshold_amount?: number | null;
  sla_hours?: number | null;
  optional?: boolean;
  parallel_group?: string | null;
};

type Definition = {
  id: string;
  code: string;
  name: string;
  entity_type: string;
  active: boolean;
  steps: Step[];
  updated_at?: string;
};

const ROLE_OPTIONS = [
  "site_engineer", "store_keeper", "purchase_manager", "project_manager",
  "accounts", "hr", "tender_manager", "director", "admin", "super_admin",
];
const ENTITY_TYPES = [
  "purchase_indent", "rfq", "purchase_order", "grn", "invoice",
  "leave_request", "expense_claim", "payroll_run", "quotation", "contract", "other",
];

function WorkflowDesignerPage() {
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const defs = useQuery({
    queryKey: ["workflow_definitions_all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("workflow_definitions" as never)
        .select("id, code, name, entity_type, active, steps, updated_at")
        .order("name");
      if (error) throw error;
      return (data ?? []) as Definition[];
    },
  });

  const selected = defs.data?.find((d) => d.id === selectedId) ?? null;

  return (
    <div className="container mx-auto p-4 md:p-6 space-y-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Workflow className="h-6 w-6" /> Workflow Designer
          </h1>
          <p className="text-sm text-muted-foreground">
            Visual approval flows with multi-step sequential or parallel approvers, amount thresholds, and SLAs.
          </p>
        </div>
        <NewWorkflowDialog onCreated={(id) => { defs.refetch(); setSelectedId(id); }} />
      </div>

      <div className="grid gap-4 md:grid-cols-[280px_1fr]">
        <Card>
          <CardHeader><CardTitle className="text-base">Workflows</CardTitle></CardHeader>
          <CardContent className="p-0">
            {defs.isLoading ? (
              <div className="p-4 text-center"><Loader2 className="h-4 w-4 animate-spin inline" /></div>
            ) : !defs.data?.length ? (
              <p className="p-4 text-sm text-muted-foreground">No workflows yet.</p>
            ) : (
              <ul className="divide-y">
                {defs.data.map((d) => (
                  <li key={d.id}>
                    <button
                      onClick={() => setSelectedId(d.id)}
                      className={`w-full text-left p-3 hover:bg-muted/50 ${selectedId === d.id ? "bg-muted" : ""}`}
                    >
                      <div className="font-medium text-sm flex items-center justify-between">
                        <span>{d.name}</span>
                        {!d.active && <Badge variant="outline" className="text-xs">off</Badge>}
                      </div>
                      <div className="text-xs text-muted-foreground font-mono">{d.entity_type} · {(d.steps ?? []).length} steps</div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {selected ? (
          <DesignerPanel
            key={selected.id}
            definition={selected}
            onSaved={() => qc.invalidateQueries({ queryKey: ["workflow_definitions_all"] })}
          />
        ) : (
          <Card>
            <CardContent className="p-12 text-center text-sm text-muted-foreground">
              Select a workflow to edit, or create a new one.
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

function DesignerPanel({ definition, onSaved }: { definition: Definition; onSaved: () => void }) {
  const [name, setName] = useState(definition.name);
  const [active, setActive] = useState(definition.active);
  const [entityType, setEntityType] = useState(definition.entity_type);
  const [steps, setSteps] = useState<Step[]>(definition.steps ?? []);
  const [saving, setSaving] = useState(false);

  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= steps.length) return;
    const arr = [...steps];
    [arr[i], arr[j]] = [arr[j], arr[i]];
    setSteps(arr);
  }
  function update(i: number, patch: Partial<Step>) {
    setSteps(steps.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  }
  function add() {
    setSteps([...steps, { role: "project_manager", label: "Approve", optional: false }]);
  }
  function remove(i: number) {
    setSteps(steps.filter((_, k) => k !== i));
  }

  async function save() {
    setSaving(true);
    const { error } = await (supabase as any).from("workflow_definitions").update({
      name, active, entity_type: entityType, steps,
    }).eq("id", definition.id);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Workflow saved");
    onSaved();
  }

  async function deleteWf() {
    if (!confirm("Delete this workflow? Active instances will keep running.")) return;
    const { error } = await (supabase as any).from("workflow_definitions").delete().eq("id", definition.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Deleted"); onSaved();
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle className="text-base">Definition</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <Label>Entity type</Label>
              <Select value={entityType} onValueChange={setEntityType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ENTITY_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Switch checked={active} onCheckedChange={setActive} />
            <Label>Active</Label>
          </div>
          <div className="text-xs text-muted-foreground font-mono">code: {definition.code}</div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Steps</CardTitle>
          <Button size="sm" variant="outline" onClick={add}><Plus className="h-3 w-3 mr-1" /> Add step</Button>
        </CardHeader>
        <CardContent className="space-y-2">
          {steps.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">No steps. Add at least one.</p>
          ) : steps.map((s, i) => (
            <div key={i} className="rounded-lg border p-3 space-y-2 bg-card">
              <div className="flex items-center justify-between">
                <Badge variant="secondary">Step {i + 1}</Badge>
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => move(i, -1)} disabled={i === 0}>
                    <ArrowUp className="h-3 w-3" />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => move(i, 1)} disabled={i === steps.length - 1}>
                    <ArrowDown className="h-3 w-3" />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => remove(i)}>
                    <Trash2 className="h-3 w-3 text-destructive" />
                  </Button>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-4">
                <div>
                  <Label className="text-xs">Approver role</Label>
                  <Select value={s.role} onValueChange={(v) => update(i, { role: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {ROLE_OPTIONS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs">Label</Label>
                  <Input value={s.label ?? ""} onChange={(e) => update(i, { label: e.target.value })} placeholder="Approve" />
                </div>
                <div>
                  <Label className="text-xs">Threshold ≥</Label>
                  <Input type="number" value={s.threshold_amount ?? ""}
                    onChange={(e) => update(i, { threshold_amount: e.target.value ? Number(e.target.value) : null })}
                    placeholder="any" />
                </div>
                <div>
                  <Label className="text-xs">SLA (hours)</Label>
                  <Input type="number" value={s.sla_hours ?? ""}
                    onChange={(e) => update(i, { sla_hours: e.target.value ? Number(e.target.value) : null })}
                    placeholder="—" />
                </div>
                <div>
                  <Label className="text-xs">Parallel group</Label>
                  <Input value={s.parallel_group ?? ""}
                    onChange={(e) => update(i, { parallel_group: e.target.value || null })}
                    placeholder="A (same letter = parallel)" />
                </div>
                <div className="flex items-end gap-2 pb-1">
                  <Switch checked={s.optional ?? false} onCheckedChange={(v) => update(i, { optional: v })} />
                  <Label className="text-xs">Optional</Label>
                </div>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="flex justify-between">
        <Button variant="destructive" onClick={deleteWf}>
          <Trash2 className="h-4 w-4 mr-1" /> Delete
        </Button>
        <Button onClick={save} disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Save className="h-4 w-4 mr-1" /> Save</>}
        </Button>
      </div>
    </div>
  );
}

function NewWorkflowDialog({ onCreated }: { onCreated: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [entityType, setEntityType] = useState("purchase_order");
  const [saving, setSaving] = useState(false);

  async function create() {
    if (!name || !code) { toast.error("Name and code required"); return; }
    setSaving(true);
    const { data, error } = await (supabase as any).from("workflow_definitions").insert({
      name, code: code.toLowerCase().replace(/\s+/g, "_"),
      entity_type: entityType, active: true, steps: [],
    }).select("id").single();
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Created");
    setOpen(false); setName(""); setCode("");
    onCreated(data.id);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-1" /> New workflow</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>New workflow</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div><Label>Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="PO Approval > 5L" /></div>
          <div><Label>Code</Label><Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="po_approval_high" /></div>
          <div>
            <Label>Entity type</Label>
            <Select value={entityType} onValueChange={setEntityType}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {ENTITY_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button onClick={create} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
