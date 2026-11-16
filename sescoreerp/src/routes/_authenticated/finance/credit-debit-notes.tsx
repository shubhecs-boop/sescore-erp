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
import { Plus, Receipt, FileMinus, FilePlus } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/finance/credit-debit-notes")({
  component: CDNPage,
});

type Form = {
  note_type: "credit" | "debit";
  party_type: "customer" | "vendor";
  client_id: string;
  vendor_id: string;
  project_id: string;
  reference_invoice_no: string;
  note_date: string;
  reason: string;
  taxable_amount: string;
  gst_amount: string;
  notes: string;
};

const emptyForm: Form = {
  note_type: "credit",
  party_type: "customer",
  client_id: "",
  vendor_id: "",
  project_id: "",
  reference_invoice_no: "",
  note_date: new Date().toISOString().slice(0, 10),
  reason: "",
  taxable_amount: "",
  gst_amount: "",
  notes: "",
};

function CDNPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(emptyForm);
  const [filter, setFilter] = useState<"all" | "credit" | "debit">("all");

  const { data = [], isLoading } = useQuery({
    queryKey: ["cdn"],
    queryFn: async () =>
      (await supabase
        .from("credit_debit_notes")
        .select("*,clients(name),vendors(name),projects(name)")
        .order("note_date", { ascending: false })
        .limit(500)).data ?? [],
  });

  const { data: clients = [] } = useQuery({
    queryKey: ["clients-min"],
    queryFn: async () => (await supabase.from("clients").select("id,name").order("name")).data ?? [],
  });
  const { data: vendors = [] } = useQuery({
    queryKey: ["vendors-min"],
    queryFn: async () => (await supabase.from("vendors").select("id,name").order("name")).data ?? [],
  });
  const { data: projects = [] } = useQuery({
    queryKey: ["projects-min"],
    queryFn: async () => (await supabase.from("projects").select("id,name").order("name")).data ?? [],
  });

  const create = useMutation({
    mutationFn: async (f: Form) => {
      if (!f.reason.trim()) throw new Error("Reason is required");
      const taxable = Number(f.taxable_amount || 0);
      const gst = Number(f.gst_amount || 0);
      if (taxable <= 0) throw new Error("Taxable amount must be greater than 0");

      const prefix = f.note_type === "credit" ? "CN" : "DN";
      const note_no = `${prefix}-${Date.now().toString().slice(-8)}`;

      const { error } = await supabase.from("credit_debit_notes").insert({
        note_no,
        note_type: f.note_type,
        party_type: f.party_type,
        client_id: f.party_type === "customer" ? f.client_id || null : null,
        vendor_id: f.party_type === "vendor" ? f.vendor_id || null : null,
        project_id: f.project_id || null,
        reference_invoice_no: f.reference_invoice_no || null,
        note_date: f.note_date,
        reason: f.reason.trim(),
        taxable_amount: taxable,
        gst_amount: gst,
        total: taxable + gst,
        status: "issued",
        notes: f.notes || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Note issued");
      setOpen(false);
      setForm(emptyForm);
      qc.invalidateQueries({ queryKey: ["cdn"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = (data as any[]).filter((r) => filter === "all" || r.note_type === filter);

  const totals = (data as any[]).reduce(
    (acc, r) => {
      if (r.note_type === "credit") acc.credit += Number(r.total ?? 0);
      else acc.debit += Number(r.total ?? 0);
      return acc;
    },
    { credit: 0, debit: 0 },
  );

  return (
    <div>
      <PageHeader
        title="Credit & Debit Notes"
        subtitle="Issue credit/debit notes against customer invoices or vendor bills with GST impact."
        action={
          <Button onClick={() => { setForm(emptyForm); setOpen(true); }}>
            <Plus className="h-4 w-4 mr-2" />New note
          </Button>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Kpi label="Total notes" value={data.length} icon={Receipt} />
        <Kpi label="Credit notes" value={(data as any[]).filter((r) => r.note_type === "credit").length} icon={FilePlus} />
        <Kpi label="Debit notes" value={(data as any[]).filter((r) => r.note_type === "debit").length} icon={FileMinus} />
        <Kpi label="Net impact" value={inr(totals.credit - totals.debit)} icon={Receipt} accent />
      </div>

      <div className="mb-3">
        <Select value={filter} onValueChange={(v) => setFilter(v as "all" | "credit" | "debit")}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All notes</SelectItem>
            <SelectItem value="credit">Credit only</SelectItem>
            <SelectItem value="debit">Debit only</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        empty={isLoading ? "Loading…" : "No notes yet."}
        columns={[
          { key: "no", header: "Note #", cell: (r) => <span className="font-mono text-xs">{r.note_no}</span> },
          { key: "type", header: "Type", cell: (r) => (
            <Badge variant="outline" className={r.note_type === "credit" ? "border-emerald-500/40 text-emerald-700" : "border-amber-500/40 text-amber-700"}>
              {r.note_type === "credit" ? "Credit" : "Debit"}
            </Badge>
          )},
          { key: "party", header: "Party", cell: (r) => (
            <div>
              <div className="font-medium">{r.party_type === "customer" ? r.clients?.name : r.vendors?.name}</div>
              <div className="text-xs text-muted-foreground capitalize">{r.party_type}{r.projects?.name ? ` · ${r.projects.name}` : ""}</div>
            </div>
          )},
          { key: "ref", header: "Ref invoice", cell: (r) => <span className="font-mono text-xs">{r.reference_invoice_no ?? "—"}</span>, hideOnMobile: true },
          { key: "reason", header: "Reason", cell: (r) => <span className="text-xs">{r.reason}</span>, hideOnMobile: true },
          { key: "date", header: "Date", cell: (r) => r.note_date, hideOnMobile: true },
          { key: "total", header: "Total", cell: (r) => <span className="font-mono">{inr(Number(r.total ?? 0))}</span> },
          { key: "status", header: "Status", cell: (r) => <Badge variant="outline" className="capitalize">{r.status}</Badge> },
        ]}
      />

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>New {form.note_type === "credit" ? "Credit" : "Debit"} Note</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Note type</Label>
                <Select value={form.note_type} onValueChange={(v) => setForm({ ...form, note_type: v as "credit" | "debit" })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="credit">Credit Note</SelectItem>
                    <SelectItem value="debit">Debit Note</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Party type</Label>
                <Select value={form.party_type} onValueChange={(v) => setForm({ ...form, party_type: v as "customer" | "vendor", client_id: "", vendor_id: "" })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="customer">Customer</SelectItem>
                    <SelectItem value="vendor">Vendor</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {form.party_type === "customer" ? (
              <div>
                <Label>Customer *</Label>
                <Select value={form.client_id} onValueChange={(v) => setForm({ ...form, client_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Select customer" /></SelectTrigger>
                  <SelectContent>
                    {(clients as any[]).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div>
                <Label>Vendor *</Label>
                <Select value={form.vendor_id} onValueChange={(v) => setForm({ ...form, vendor_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Select vendor" /></SelectTrigger>
                  <SelectContent>
                    {(vendors as any[]).map((v) => <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div>
              <Label>Project (optional)</Label>
              <Select value={form.project_id} onValueChange={(v) => setForm({ ...form, project_id: v })}>
                <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
                <SelectContent>
                  {(projects as any[]).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Reference invoice #</Label>
                <Input value={form.reference_invoice_no} onChange={(e) => setForm({ ...form, reference_invoice_no: e.target.value })} placeholder="INV-..." />
              </div>
              <div>
                <Label>Date *</Label>
                <Input type="date" value={form.note_date} onChange={(e) => setForm({ ...form, note_date: e.target.value })} />
              </div>
            </div>

            <div>
              <Label>Reason *</Label>
              <Input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="e.g. Rate revision, Short supply, Quality issue" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Taxable amount *</Label>
                <Input type="number" step="0.01" value={form.taxable_amount} onChange={(e) => setForm({ ...form, taxable_amount: e.target.value })} />
              </div>
              <div>
                <Label>GST amount</Label>
                <Input type="number" step="0.01" value={form.gst_amount} onChange={(e) => setForm({ ...form, gst_amount: e.target.value })} />
              </div>
            </div>

            <Card><CardContent className="p-3 flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Total</span>
              <span className="font-mono text-lg font-bold">{inr(Number(form.taxable_amount || 0) + Number(form.gst_amount || 0))}</span>
            </CardContent></Card>

            <div>
              <Label>Notes</Label>
              <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} />
            </div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => create.mutate(form)} disabled={create.isPending}>Issue note</Button>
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

function inr(n: number) {
  if (!n && n !== 0) return "—";
  if (Math.abs(n) >= 10000000) return `₹${(n / 10000000).toFixed(2)}Cr`;
  if (Math.abs(n) >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  return `₹${n.toLocaleString("en-IN")}`;
}
