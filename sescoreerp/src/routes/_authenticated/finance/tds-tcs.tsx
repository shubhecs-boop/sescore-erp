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
import { Plus, Receipt, IndianRupee } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/finance/tds-tcs")({
  component: TdsTcsPage,
});

const SECTIONS_TDS = ["194C", "194I", "194J", "194Q", "194A", "194H", "192", "Other"];
const SECTIONS_TCS = ["206C(1)", "206C(1H)", "206CR", "Other"];

function TdsTcsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "tds" | "tcs">("all");
  const [form, setForm] = useState({
    tax_type: "tds" as "tds" | "tcs",
    party_name: "",
    pan: "",
    section: "194C",
    amount: "",
    tds_amount: "",
    txn_date: new Date().toISOString().slice(0, 10),
    challan_no: "",
    notes: "",
  });

  const { data: rows = [] } = useQuery({
    queryKey: ["tds_tcs", filter],
    queryFn: async () => {
      let q = supabase.from("tds_entries").select("*").order("txn_date", { ascending: false }).limit(500);
      if (filter !== "all") q = q.eq("tax_type", filter);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });

  const totals = useMemo(() => {
    const tds = rows.filter((r: any) => r.tax_type === "tds").reduce((s: number, r: any) => s + Number(r.tds_amount || 0), 0);
    const tcs = rows.filter((r: any) => r.tax_type === "tcs").reduce((s: number, r: any) => s + Number(r.tds_amount || 0), 0);
    const base = rows.reduce((s: number, r: any) => s + Number(r.amount || 0), 0);
    return { tds, tcs, base };
  }, [rows]);

  const create = useMutation({
    mutationFn: async () => {
      if (!form.party_name || !form.amount || !form.tds_amount) throw new Error("Party, amount and tax amount required");
      const { error } = await supabase.from("tds_entries").insert({
        tax_type: form.tax_type,
        party_name: form.party_name,
        pan: form.pan || null,
        section: form.section,
        amount: Number(form.amount),
        tds_amount: Number(form.tds_amount),
        txn_date: form.txn_date,
        challan_no: form.challan_no || null,
        notes: form.notes || null,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Entry recorded");
      setOpen(false);
      setForm({ ...form, party_name: "", pan: "", amount: "", tds_amount: "", challan_no: "", notes: "" });
      qc.invalidateQueries({ queryKey: ["tds_tcs"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const sections = form.tax_type === "tds" ? SECTIONS_TDS : SECTIONS_TCS;

  return (
    <div className="space-y-4">
      <PageHeader title="TDS / TCS Register" subtitle="Withholding tax entries by section" action={
        <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4 mr-1" /> New Entry</Button>
      } />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Base Amount</div><div className="text-xl font-semibold flex items-center gap-1"><IndianRupee className="h-4 w-4" />{totals.base.toLocaleString("en-IN")}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">TDS Deducted</div><div className="text-xl font-semibold text-amber-600">₹{totals.tds.toLocaleString("en-IN")}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">TCS Collected</div><div className="text-xl font-semibold text-emerald-600">₹{totals.tcs.toLocaleString("en-IN")}</div></CardContent></Card>
      </div>

      <div className="flex gap-2">
        {(["all", "tds", "tcs"] as const).map((f) => (
          <Button key={f} size="sm" variant={filter === f ? "default" : "outline"} onClick={() => setFilter(f)} className="capitalize">{f}</Button>
        ))}
      </div>

      <ResponsiveTable
        rows={rows}
        rowKey={(r: any) => r.id}
        columns={[
          { key: "date", header: "Date", cell: (r: any) => r.txn_date },
          { key: "type", header: "Type", cell: (r: any) => <Badge variant={r.tax_type === "tds" ? "outline" : "secondary"} className="uppercase">{r.tax_type}</Badge> },
          { key: "party", header: "Party", cell: (r: any) => <div><div className="font-medium">{r.party_name}</div>{r.pan && <div className="text-xs text-muted-foreground">{r.pan}</div>}</div> },
          { key: "section", header: "Section", cell: (r: any) => r.section },
          { key: "amount", header: "Base", cell: (r: any) => `₹${Number(r.amount).toLocaleString("en-IN")}` },
          { key: "tax", header: "Tax", cell: (r: any) => `₹${Number(r.tds_amount).toLocaleString("en-IN")}` },
          { key: "challan", header: "Challan", cell: (r: any) => r.challan_no || <span className="text-muted-foreground">—</span> },
        ]}
        primaryColumn="party"
        empty={<div className="flex flex-col items-center gap-2"><Receipt className="h-8 w-8 text-muted-foreground" /><div>No TDS/TCS entries yet</div></div>}
      />

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>New TDS / TCS Entry</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Type</Label>
                <Select value={form.tax_type} onValueChange={(v: any) => setForm({ ...form, tax_type: v, section: v === "tds" ? "194C" : "206C(1)" })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="tds">TDS (Deducted)</SelectItem><SelectItem value="tcs">TCS (Collected)</SelectItem></SelectContent>
                </Select>
              </div>
              <div><Label>Date</Label><Input type="date" value={form.txn_date} onChange={(e) => setForm({ ...form, txn_date: e.target.value })} /></div>
            </div>
            <div><Label>Party Name *</Label><Input value={form.party_name} onChange={(e) => setForm({ ...form, party_name: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>PAN</Label><Input value={form.pan} onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })} /></div>
              <div><Label>Section</Label>
                <Select value={form.section} onValueChange={(v) => setForm({ ...form, section: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{sections.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Base Amount *</Label><Input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
              <div><Label>{form.tax_type === "tds" ? "TDS" : "TCS"} Amount *</Label><Input type="number" value={form.tds_amount} onChange={(e) => setForm({ ...form, tds_amount: e.target.value })} /></div>
            </div>
            <div><Label>Challan No.</Label><Input value={form.challan_no} onChange={(e) => setForm({ ...form, challan_no: e.target.value })} /></div>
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
