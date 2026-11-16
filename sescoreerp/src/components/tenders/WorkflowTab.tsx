import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Plus, Trash2, Sparkles, Wallet } from "lucide-react";
import { toast } from "sonner";
import { format, differenceInDays } from "date-fns";

const STATUSES = ["pending","in_progress","done","blocked"] as const;

// Standard EPC bid checklist with offset days from submission deadline
const DEFAULTS: { name: string; offset: number }[] = [
  { name: "Download tender documents", offset: 14 },
  { name: "Site visit & joint inspection", offset: 12 },
  { name: "Pre-bid queries raised", offset: 10 },
  { name: "Eligibility documents pack ready", offset: 6 },
  { name: "Technical bid prepared", offset: 4 },
  { name: "Commercial bid (BOQ) prepared", offset: 3 },
  { name: "EMD / Tender fee arranged", offset: 3 },
  { name: "Internal bid review & approval", offset: 2 },
  { name: "Bid uploaded / submitted", offset: 0 },
  { name: "Acknowledgement saved", offset: 0 },
];

type Step = { id: string; step_name: string; status: string | null; assigned_to: string | null; due_at: string | null; completed_at: string | null; notes: string | null; sort_order: number };
type Profile = { id: string; full_name: string | null; email: string };

export function WorkflowTab({ tenderId, submissionDeadline }: { tenderId: string; submissionDeadline?: string | null }) {
  const [steps, setSteps] = useState<Step[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [emdForm, setEmdForm] = useState<any | null>(null);

  async function load() {
    const [{ data: s }, { data: p }] = await Promise.all([
      supabase.from("tender_bid_workflow_steps").select("*").eq("tender_id", tenderId).order("sort_order"),
      supabase.from("profiles").select("id,full_name,email").order("full_name"),
    ]);
    setSteps((s ?? []) as Step[]);
    setProfiles((p ?? []) as Profile[]);
  }
  useEffect(() => { load(); }, [tenderId]);

  async function seed() {
    if (steps.length > 0 && !confirm("Workflow already has steps. Add the default checklist anyway?")) return;
    const base = submissionDeadline ? new Date(submissionDeadline).getTime() : null;
    const startOrder = steps.length;
    const rows = DEFAULTS.map((d, i) => ({
      tender_id: tenderId,
      step_name: d.name,
      sort_order: startOrder + i,
      status: "pending",
      due_at: base ? new Date(base - d.offset * 86400000).toISOString() : null,
    }));
    const { error } = await supabase.from("tender_bid_workflow_steps").insert(rows);
    if (error) toast.error(error.message); else { toast.success("Default workflow seeded"); load(); }
  }

  async function addStep() {
    if (!name.trim()) return;
    const { error } = await supabase.from("tender_bid_workflow_steps").insert({ tender_id: tenderId, step_name: name, sort_order: steps.length, status: "pending" });
    if (error) toast.error(error.message);
    else { setName(""); setAdding(false); load(); }
  }
  async function patch(id: string, p: Partial<Step>) {
    const { error } = await supabase.from("tender_bid_workflow_steps").update(p).eq("id", id);
    if (error) toast.error(error.message); else load();
  }
  async function complete(id: string, done: boolean) {
    await patch(id, { status: done ? "done" : "pending", completed_at: done ? new Date().toISOString() : null });
  }

  function isEmdStep(name: string) {
    return /emd|tender fee/i.test(name);
  }
  function openEmdForm() {
    setEmdForm({
      tender_id: tenderId,
      instrument_type: "EMD",
      status: "active",
      issue_date: new Date().toISOString().slice(0, 10),
      validity_date: submissionDeadline ? new Date(new Date(submissionDeadline).getTime() + 90 * 86400000).toISOString().slice(0, 10) : "",
    });
  }
  async function saveEmd() {
    if (!emdForm) return;
    if (!emdForm.amount) return toast.error("Amount required");
    const payload = { ...emdForm, amount: Number(emdForm.amount) };
    const { error } = await supabase.from("tender_emd_bg").insert(payload);
    if (error) return toast.error(error.message);
    // Auto-mark the EMD step done
    const emdStep = steps.find((s) => isEmdStep(s.step_name));
    if (emdStep && emdStep.status !== "done") {
      await supabase.from("tender_bid_workflow_steps").update({ status: "done", completed_at: new Date().toISOString() }).eq("id", emdStep.id);
    }
    toast.success("EMD recorded & step marked done");
    setEmdForm(null); load();
  }
  async function del(id: string) {
    await supabase.from("tender_bid_workflow_steps").delete().eq("id", id); load();
  }

  const total = steps.length;
  const doneCount = steps.filter((s) => s.status === "done").length;
  const pct = total ? Math.round((doneCount / total) * 100) : 0;
  const daysLeft = submissionDeadline ? differenceInDays(new Date(submissionDeadline), new Date()) : null;

  return (
    <Card className="p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex-1 min-w-[200px]">
          <div className="flex items-center justify-between text-sm mb-1">
            <span><b>{doneCount}/{total}</b> steps done</span>
            {daysLeft !== null && (
              <Badge variant={daysLeft < 0 ? "destructive" : daysLeft <= 3 ? "destructive" : daysLeft <= 7 ? "default" : "secondary"}>
                {daysLeft < 0 ? `${Math.abs(daysLeft)}d overdue` : `${daysLeft}d to submission`}
              </Badge>
            )}
          </div>
          <Progress value={pct} className="h-2" />
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={seed}><Sparkles className="h-4 w-4 mr-1" />Seed defaults</Button>
          <Button size="sm" onClick={() => setAdding(!adding)}><Plus className="h-4 w-4 mr-1" />Step</Button>
        </div>
      </div>

      {adding && (
        <div className="flex gap-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Step name" onKeyDown={(e) => e.key === "Enter" && addStep()} />
          <Button size="sm" onClick={addStep}>Add</Button>
        </div>
      )}

      {steps.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-6">No workflow steps. Click <b>Seed defaults</b> for a standard EPC bid checklist.</p>
      ) : (
        <div className="space-y-2">
          {steps.map((s) => (
            <div key={s.id} className={`grid sm:grid-cols-12 gap-2 items-center p-2 border rounded-md text-sm ${s.status === "done" ? "bg-emerald-50 dark:bg-emerald-950/20" : "hover:bg-muted/30"}`}>
              <input type="checkbox" className="sm:col-span-1 ml-2" checked={s.status === "done"} onChange={(e) => complete(s.id, e.target.checked)} />
              <span className={`sm:col-span-4 ${s.status === "done" ? "line-through text-muted-foreground" : ""}`}>{s.step_name}</span>
              <select className="sm:col-span-2 h-8 rounded-md border bg-background px-2 text-xs" value={s.status ?? "pending"} onChange={(e) => patch(s.id, { status: e.target.value })}>
                {STATUSES.map((x) => <option key={x} value={x}>{x.replace("_"," ")}</option>)}
              </select>
              <select className="sm:col-span-2 h-8 rounded-md border bg-background px-2 text-xs" value={s.assigned_to ?? ""} onChange={(e) => patch(s.id, { assigned_to: e.target.value || null })}>
                <option value="">— owner —</option>
                {profiles.map((p) => <option key={p.id} value={p.id}>{p.full_name ?? p.email}</option>)}
              </select>
              <input type="date" className="sm:col-span-2 h-8 rounded-md border bg-background px-2 text-xs"
                value={s.due_at ? s.due_at.slice(0, 10) : ""}
                onChange={(e) => patch(s.id, { due_at: e.target.value ? new Date(e.target.value).toISOString() : null })} />
              {isEmdStep(s.step_name) && s.status !== "done" && (
                <Button size="sm" variant="outline" className="sm:col-span-12 h-8" onClick={openEmdForm}><Wallet className="h-3.5 w-3.5 mr-1" />Record EMD now</Button>
              )}
              <Button size="sm" variant="ghost" className="sm:col-span-1 h-8" onClick={() => del(s.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
              {s.due_at && s.status !== "done" && (
                <span className="sm:col-span-12 text-xs text-muted-foreground pl-9">due {format(new Date(s.due_at), "dd MMM yyyy")}</span>
              )}
            </div>
          ))}
        </div>
      )}

      {emdForm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={() => setEmdForm(null)}>
          <Card className="p-4 w-full max-w-md space-y-2" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-semibold flex items-center gap-2"><Wallet className="h-4 w-4" />Record EMD instrument</h3>
            <div className="grid grid-cols-2 gap-2">
              <select className="h-9 rounded-md border bg-background px-2 text-sm col-span-2" value={emdForm.instrument_type} onChange={(e) => setEmdForm({ ...emdForm, instrument_type: e.target.value })}>
                <option value="EMD">EMD</option>
                <option value="DD">Demand Draft</option>
                <option value="BG">Bank Guarantee</option>
                <option value="FDR">FDR</option>
              </select>
              <Input placeholder="Reference no" value={emdForm.reference_no ?? ""} onChange={(e) => setEmdForm({ ...emdForm, reference_no: e.target.value })} />
              <Input placeholder="Bank" value={emdForm.bank_name ?? ""} onChange={(e) => setEmdForm({ ...emdForm, bank_name: e.target.value })} />
              <Input type="number" placeholder="Amount *" value={emdForm.amount ?? ""} onChange={(e) => setEmdForm({ ...emdForm, amount: e.target.value })} />
              <Input placeholder="Beneficiary" value={emdForm.beneficiary ?? ""} onChange={(e) => setEmdForm({ ...emdForm, beneficiary: e.target.value })} />
              <div className="text-xs"><label>Issue date</label><Input type="date" value={emdForm.issue_date ?? ""} onChange={(e) => setEmdForm({ ...emdForm, issue_date: e.target.value })} /></div>
              <div className="text-xs"><label>Validity</label><Input type="date" value={emdForm.validity_date ?? ""} onChange={(e) => setEmdForm({ ...emdForm, validity_date: e.target.value })} /></div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button size="sm" variant="ghost" onClick={() => setEmdForm(null)}>Cancel</Button>
              <Button size="sm" onClick={saveEmd}>Save & mark done</Button>
            </div>
          </Card>
        </div>
      )}
    </Card>
  );
}
