import { createFileRoute } from "@tanstack/react-router";
import { useState, useMemo } from "react";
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
import { Plus, Wallet, IndianRupee } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/finance/advances")({
  component: AdvancesPage,
});

function AdvancesPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "customer" | "vendor">("all");
  const [form, setForm] = useState({
    party_type: "customer" as "customer" | "vendor",
    client_id: "",
    vendor_id: "",
    project_id: "",
    advance_date: new Date().toISOString().slice(0, 10),
    amount: "",
    mode: "bank",
    reference: "",
    notes: "",
  });

  const { data: rows = [] } = useQuery({
    queryKey: ["party_advances", filter],
    queryFn: async () => {
      let q = supabase
        .from("party_advances")
        .select("*, clients(name), vendors(name), projects(name, project_code)")
        .order("advance_date", { ascending: false }).limit(500);
      if (filter !== "all") q = q.eq("party_type", filter);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: clients = [] } = useQuery({ queryKey: ["clients_min"], queryFn: async () => (await supabase.from("clients").select("id,name").order("name")).data ?? [] });
  const { data: vendors = [] } = useQuery({ queryKey: ["vendors_min"], queryFn: async () => (await supabase.from("vendors").select("id,name").order("name")).data ?? [] });
  const { data: projects = [] } = useQuery({ queryKey: ["projects_min"], queryFn: async () => (await supabase.from("projects").select("id,name,project_code").order("name")).data ?? [] });

  const totals = useMemo(() => {
    const cust = rows.filter((r: any) => r.party_type === "customer").reduce((s: number, r: any) => s + Number(r.amount) - Number(r.adjusted_amount || 0), 0);
    const vend = rows.filter((r: any) => r.party_type === "vendor").reduce((s: number, r: any) => s + Number(r.amount) - Number(r.adjusted_amount || 0), 0);
    return { cust, vend };
  }, [rows]);

  const create = useMutation({
    mutationFn: async () => {
      if (!form.amount) throw new Error("Amount is required");
      if (form.party_type === "customer" && !form.client_id) throw new Error("Select a customer");
      if (form.party_type === "vendor" && !form.vendor_id) throw new Error("Select a vendor");
      const { error } = await supabase.from("party_advances").insert({
        party_type: form.party_type,
        client_id: form.party_type === "customer" ? form.client_id : null,
        vendor_id: form.party_type === "vendor" ? form.vendor_id : null,
        project_id: form.project_id || null,
        advance_date: form.advance_date,
        amount: Number(form.amount),
        mode: form.mode,
        reference: form.reference || null,
        notes: form.notes || null,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Advance recorded");
      setOpen(false);
      setForm({ ...form, client_id: "", vendor_id: "", project_id: "", amount: "", reference: "", notes: "" });
      qc.invalidateQueries({ queryKey: ["party_advances"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <PageHeader title="Customer / Vendor Advances" subtitle="Track advance payments and outstanding balance" action={
        <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4 mr-1" /> New Advance</Button>
      } />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Customer advances (outstanding)</div><div className="text-xl font-semibold text-emerald-600 flex items-center gap-1"><IndianRupee className="h-4 w-4" />{totals.cust.toLocaleString("en-IN")}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Vendor advances (recoverable)</div><div className="text-xl font-semibold text-amber-600 flex items-center gap-1"><IndianRupee className="h-4 w-4" />{totals.vend.toLocaleString("en-IN")}</div></CardContent></Card>
      </div>

      <div className="flex gap-2">
        {(["all", "customer", "vendor"] as const).map((f) => (
          <Button key={f} size="sm" variant={filter === f ? "default" : "outline"} onClick={() => setFilter(f)} className="capitalize">{f}</Button>
        ))}
      </div>

      <ResponsiveTable
        rows={rows}
        rowKey={(r: any) => r.id}
        columns={[
          { key: "date", header: "Date", cell: (r: any) => r.advance_date },
          { key: "type", header: "Type", cell: (r: any) => <Badge variant={r.party_type === "customer" ? "default" : "secondary"} className="capitalize">{r.party_type}</Badge> },
          { key: "party", header: "Party", cell: (r: any) => r.clients?.name || r.vendors?.name || "—" },
          { key: "project", header: "Project", cell: (r: any) => r.projects ? `${r.projects.project_code ?? ""} ${r.projects.name}` : <span className="text-muted-foreground">—</span> },
          { key: "amount", header: "Amount", cell: (r: any) => `₹${Number(r.amount).toLocaleString("en-IN")}` },
          { key: "adjusted", header: "Adjusted", cell: (r: any) => `₹${Number(r.adjusted_amount || 0).toLocaleString("en-IN")}` },
          { key: "balance", header: "Balance", cell: (r: any) => <span className="font-medium">₹{(Number(r.amount) - Number(r.adjusted_amount || 0)).toLocaleString("en-IN")}</span> },
          { key: "status", header: "Status", cell: (r: any) => <Badge variant="outline" className="capitalize">{r.status.replace(/_/g, " ")}</Badge> },
        ]}
        primaryColumn="party"
        empty={<div className="flex flex-col items-center gap-2"><Wallet className="h-8 w-8 text-muted-foreground" /><div>No advances recorded</div></div>}
      />

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>New Advance</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Party Type</Label>
                <Select value={form.party_type} onValueChange={(v: any) => setForm({ ...form, party_type: v, client_id: "", vendor_id: "" })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="customer">Customer</SelectItem><SelectItem value="vendor">Vendor</SelectItem></SelectContent>
                </Select>
              </div>
              <div><Label>Date</Label><Input type="date" value={form.advance_date} onChange={(e) => setForm({ ...form, advance_date: e.target.value })} /></div>
            </div>
            {form.party_type === "customer" ? (
              <div><Label>Customer *</Label>
                <Select value={form.client_id} onValueChange={(v) => setForm({ ...form, client_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Select customer" /></SelectTrigger>
                  <SelectContent>{clients.map((c: any) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            ) : (
              <div><Label>Vendor *</Label>
                <Select value={form.vendor_id} onValueChange={(v) => setForm({ ...form, vendor_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Select vendor" /></SelectTrigger>
                  <SelectContent>{vendors.map((v: any) => <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            )}
            <div><Label>Project (optional)</Label>
              <Select value={form.project_id} onValueChange={(v) => setForm({ ...form, project_id: v })}>
                <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>{projects.map((p: any) => <SelectItem key={p.id} value={p.id}>{p.project_code} — {p.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Amount *</Label><Input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
              <div><Label>Mode</Label>
                <Select value={form.mode} onValueChange={(v) => setForm({ ...form, mode: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{["bank","cash","upi","cheque","neft","rtgs","imps","card","other"].map((m) => <SelectItem key={m} value={m}>{m.toUpperCase()}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div><Label>Reference / UTR</Label><Input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} /></div>
            <div><Label>Notes</Label><Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => create.mutate()} disabled={create.isPending}>{create.isPending ? "Saving…" : "Save"}</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
