import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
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
import { Plus, Receipt, Clock, CheckCircle2, Wallet, Upload, FileCheck2, X, Loader2, Paperclip } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/hrms/expense-claims")({ component: ExpenseClaimsPage });

const CATEGORIES = ["travel", "food", "fuel", "lodging", "office_supplies", "client_entertainment", "other"];
const BUCKET = "documents";
const MAX_MB = 10;
const ACCEPT = "application/pdf,image/jpeg,image/png,image/webp";

type Form = { employee_id: string; category: string; description: string; amount: string; claim_date: string; project_id: string };
const empty: Form = { employee_id: "", category: "travel", description: "", amount: "", claim_date: new Date().toISOString().slice(0, 10), project_id: "" };

/** Receipts live in the documents bucket under expense-receipts/<user>/…; the stored value is the storage path. */
async function openReceipt(path: string) {
  if (/^https?:\/\//.test(path)) { window.open(path, "_blank"); return; }
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60 * 10);
  if (error || !data?.signedUrl) { toast.error("Could not open receipt"); return; }
  window.open(data.signedUrl, "_blank");
}

function ExpenseClaimsPage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(empty);
  const [filter, setFilter] = useState("all");
  const [receipt, setReceipt] = useState<{ file: File; preview: string | null } | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const { data = [], isLoading } = useQuery({
    queryKey: ["expense-claims"],
    queryFn: async () => (await supabase.from("expense_claims").select("*,employees(name:full_name),projects(name)").order("claim_date", { ascending: false }).limit(500)).data ?? [],
  });
  const { data: employees = [] } = useQuery({ queryKey: ["emp-min"], queryFn: async () => (await supabase.from("employees").select("id,name:full_name").order("full_name")).data ?? [] });
  const { data: projects = [] } = useQuery({ queryKey: ["proj-min"], queryFn: async () => (await supabase.from("projects").select("id,name").order("name")).data ?? [] });

  function pickFile(f: File | null) {
    if (!f) { setReceipt(null); return; }
    if (f.size > MAX_MB * 1024 * 1024) { toast.error(`Receipt must be under ${MAX_MB} MB`); return; }
    if (!ACCEPT.split(",").includes(f.type)) { toast.error("Upload a PDF or image (JPG / PNG / WEBP)"); return; }
    setReceipt({ file: f, preview: f.type.startsWith("image/") ? URL.createObjectURL(f) : null });
  }

  const create = useMutation({
    mutationFn: async (f: Form) => {
      if (!f.employee_id) throw new Error("Employee required");
      if (!Number(f.amount)) throw new Error("Amount required");
      if (!receipt) throw new Error("Please attach the bill / receipt — claims cannot be submitted without it");
      setUploading(true);
      const safe = receipt.file.name.replace(/[^\w.-]+/g, "_");
      const path = `expense-receipts/${user?.id ?? "anon"}/${Date.now()}-${safe}`;
      const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, receipt.file, { contentType: receipt.file.type, upsert: false });
      setUploading(false);
      if (upErr) throw new Error(`Receipt upload failed: ${upErr.message}`);
      const claim_no = `EXP-${Date.now().toString().slice(-8)}`;
      const { error } = await supabase.from("expense_claims").insert({
        claim_no, employee_id: f.employee_id, category: f.category, description: f.description || null,
        amount: Number(f.amount), claim_date: f.claim_date, project_id: f.project_id || null, status: "submitted",
        receipt_url: path,
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Claim submitted with receipt"); setOpen(false); setForm(empty); setReceipt(null); qc.invalidateQueries({ queryKey: ["expense-claims"] }); },
    onError: (e: Error) => { setUploading(false); toast.error(e.message); },
  });

  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const patch: any = { status };
      if (status === "approved") patch.approved_at = new Date().toISOString();
      if (status === "paid") patch.paid_at = new Date().toISOString();
      const { error } = await supabase.from("expense_claims").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Updated"); qc.invalidateQueries({ queryKey: ["expense-claims"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = (data as any[]).filter((r) => filter === "all" || r.status === filter);
  const k = (s: string) => (data as any[]).filter((r) => r.status === s).length;
  const totalPending = (data as any[]).filter((r) => r.status === "submitted" || r.status === "approved").reduce((s, r) => s + Number(r.amount || 0), 0);
  const canSubmit = !!form.employee_id && !!Number(form.amount) && !!receipt && !create.isPending;

  return (
    <div>
      <PageHeader title="Expense Claims" subtitle="Employee reimbursements and approvals. A bill or receipt is mandatory for every claim."
        action={<Button onClick={() => { setForm(empty); setReceipt(null); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />New claim</Button>} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Kpi label="Total" value={data.length} icon={Receipt} />
        <Kpi label="Submitted" value={k("submitted")} icon={Clock} />
        <Kpi label="Approved" value={k("approved")} icon={CheckCircle2} />
        <Kpi label="Pending ₹" value={totalPending.toLocaleString("en-IN")} icon={Wallet} accent />
      </div>

      <div className="mb-3">
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="submitted">Submitted</SelectItem>
            <SelectItem value="approved">Approved</SelectItem>
            <SelectItem value="paid">Paid</SelectItem>
            <SelectItem value="rejected">Rejected</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <ResponsiveTable rows={rows} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No claims."}
        columns={[
          { key: "no", header: "Claim #", cell: (r) => <span className="font-mono text-xs">{r.claim_no}</span> },
          { key: "emp", header: "Employee", cell: (r) => r.employees?.name ?? "—" },
          { key: "cat", header: "Category", cell: (r) => <Badge variant="outline" className="capitalize">{r.category.replace("_", " ")}</Badge> },
          { key: "amt", header: "Amount", cell: (r) => `₹${Number(r.amount).toLocaleString("en-IN")}` },
          { key: "date", header: "Date", cell: (r) => r.claim_date, hideOnMobile: true },
          { key: "bill", header: "Bill", cell: (r) => r.receipt_url
            ? <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => openReceipt(r.receipt_url)}><Paperclip className="h-3.5 w-3.5 mr-1" />View</Button>
            : <Badge variant="outline" className="text-[10px] border-red-500/40 text-red-700">Missing</Badge> },
          { key: "status", header: "Status", cell: (r) => <Badge variant="outline" className="capitalize">{r.status}</Badge> },
          { key: "act", header: "", cell: (r) => (
            <div className="flex gap-1">
              {r.status === "submitted" && <Button size="sm" variant="outline" disabled={!r.receipt_url} title={r.receipt_url ? "" : "Cannot approve without a bill"} onClick={() => setStatus.mutate({ id: r.id, status: "approved" })}>Approve</Button>}
              {r.status === "submitted" && <Button size="sm" variant="ghost" onClick={() => setStatus.mutate({ id: r.id, status: "rejected" })}>Reject</Button>}
              {r.status === "approved" && <Button size="sm" onClick={() => setStatus.mutate({ id: r.id, status: "paid" })}>Pay</Button>}
            </div>
          )},
        ]} />

      <Drawer open={open} onOpenChange={(o) => { setOpen(o); if (!o) setReceipt(null); }}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>New Expense Claim</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div><Label>Employee *</Label>
              <Select value={form.employee_id} onValueChange={(v) => setForm({ ...form, employee_id: v })}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>{(employees as any[]).map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Category</Label>
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c} className="capitalize">{c.replace("_", " ")}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label>Amount *</Label><Input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Date</Label><Input type="date" value={form.claim_date} onChange={(e) => setForm({ ...form, claim_date: e.target.value })} /></div>
              <div><Label>Project</Label>
                <Select value={form.project_id} onValueChange={(v) => setForm({ ...form, project_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Optional" /></SelectTrigger>
                  <SelectContent>{(projects as any[]).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div><Label>Description</Label><Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>

            {/* Mandatory bill / receipt */}
            <div>
              <Label>Bill / receipt * <span className="text-xs text-muted-foreground font-normal">(PDF or photo, max {MAX_MB} MB)</span></Label>
              <input ref={fileRef} type="file" accept={ACCEPT} className="hidden" onChange={(e) => pickFile(e.target.files?.[0] ?? null)} />
              {!receipt ? (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); pickFile(e.dataTransfer.files?.[0] ?? null); }}
                  className="mt-1 w-full rounded-lg border-2 border-dashed p-5 text-center text-sm text-muted-foreground hover:border-primary/50 hover:text-primary transition-colors"
                >
                  <Upload className="h-5 w-5 mx-auto mb-1" />
                  Click to upload or drop the bill here
                  <div className="text-[11px] mt-0.5">Required — the claim cannot be submitted without it</div>
                </button>
              ) : (
                <div className="mt-1 flex items-center gap-3 rounded-lg border p-2.5">
                  {receipt.preview ? <img src={receipt.preview} alt="" className="h-12 w-12 rounded object-cover" /> : <div className="grid h-12 w-12 place-items-center rounded bg-muted"><FileCheck2 className="h-5 w-5 text-emerald-600" /></div>}
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{receipt.file.name}</div>
                    <div className="text-[11px] text-muted-foreground">{(receipt.file.size / 1024).toFixed(0)} KB · {receipt.file.type}</div>
                  </div>
                  <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setReceipt(null)} aria-label="Remove receipt"><X className="h-4 w-4" /></Button>
                </div>
              )}
            </div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => create.mutate(form)} disabled={!canSubmit} title={!receipt ? "Attach the bill first" : ""}>
              {create.isPending || uploading ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : null}
              {uploading ? "Uploading…" : "Submit claim"}
            </Button>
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
