import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger, DrawerFooter } from "@/components/detail-drawer";
import { Loader2, Upload, FileText } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/vendor/invoices")({ component: VendorInvoices });

interface Invoice {
  id: string; invoice_no: string; invoice_date: string; basic_amount: number; gst_amount: number; total_amount: number;
  status: string; match_status: string; due_date: string | null; po_id: string | null; file_url: string | null; notes: string | null;
}
interface POOpt { id: string; po_no: string | null; grand_total: number | null }

function statusVariant(s: string) {
  if (s === "paid") return "default";
  if (s === "disputed") return "destructive";
  if (s === "partial") return "secondary";
  return "outline";
}

function VendorInvoices() {
  const [list, setList] = useState<Invoice[]>([]);
  const [pos, setPos] = useState<POOpt[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) { setLoading(false); return; }
    const { data: vu } = await supabase
      .from("vendor_users").select("vendor_id").eq("user_id", session.user.id).maybeSingle();
    if (!vu) { setList([]); setPos([]); setLoading(false); return; }
    const [i, p] = await Promise.all([
      supabase.from("vendor_invoices")
        .select("id, invoice_no, invoice_date, basic_amount, gst_amount, total_amount, status, match_status, due_date, po_id, file_url, notes")
        .eq("vendor_id", vu.vendor_id)
        .order("invoice_date", { ascending: false }),
      supabase.from("purchase_orders")
        .select("id, po_no, grand_total")
        .eq("vendor_id", vu.vendor_id)
        .order("po_date", { ascending: false }),
    ]);
    setList((i.data ?? []) as Invoice[]);
    setPos((p.data ?? []) as POOpt[]);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);


  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Invoices</h1>
          <p className="text-sm text-muted-foreground">Upload invoices against acknowledged POs. The buyer reviews and approves.</p>
        </div>
        <UploadDrawer pos={pos} onSaved={load} />
      </div>
      {loading ? <Spinner /> : (
        <Card><CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase">
              <tr>
                <th className="text-left p-2">Invoice</th>
                <th className="text-left p-2">Date</th>
                <th className="text-right p-2">Amount</th>
                <th className="text-left p-2">Status</th>
                <th className="text-left p-2">3-way match</th>
                <th className="text-left p-2">Due</th>
                <th className="p-2"></th>
              </tr>
            </thead>
            <tbody>
              {list.map((v) => (
                <tr key={v.id} className="border-t">
                  <td className="p-2 font-medium">{v.invoice_no}</td>
                  <td className="p-2">{new Date(v.invoice_date).toLocaleDateString()}</td>
                  <td className="p-2 text-right">₹{Number(v.total_amount).toLocaleString("en-IN")}</td>
                  <td className="p-2"><Badge variant={statusVariant(v.status)}>{v.status}</Badge></td>
                  <td className="p-2"><Badge variant="outline">{v.match_status}</Badge></td>
                  <td className="p-2">{v.due_date ? new Date(v.due_date).toLocaleDateString() : "—"}</td>
                  <td className="p-2 text-right">
                    {v.file_url && (
                      <Button asChild size="sm" variant="ghost">
                        <a href={v.file_url} target="_blank" rel="noreferrer"><FileText className="h-3 w-3 mr-1" /> View</a>
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
              {list.length === 0 && <tr><td colSpan={7} className="p-8 text-center text-sm text-muted-foreground">No invoices yet.</td></tr>}
            </tbody>
          </table>
        </CardContent></Card>
      )}
    </div>
  );
}

function Spinner() { return <div className="grid place-items-center h-32"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>; }

function UploadDrawer({ pos, onSaved }: { pos: POOpt[]; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    invoice_no: "", invoice_date: new Date().toISOString().slice(0, 10),
    basic_amount: "", gst_amount: "", due_date: "", po_id: "", notes: "",
  });
  const [file, setFile] = useState<File | null>(null);

  const reset = () => {
    setF({ invoice_no: "", invoice_date: new Date().toISOString().slice(0, 10), basic_amount: "", gst_amount: "", due_date: "", po_id: "", notes: "" });
    setFile(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const { data: vu } = await supabase.from("vendor_users").select("vendor_id").eq("user_id", session!.user.id).maybeSingle();
      if (!vu) throw new Error("Vendor link missing");

      let file_url: string | null = null;
      if (file) {
        const path = `${vu.vendor_id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        const up = await supabase.storage.from("vendor-invoices").upload(path, file, { upsert: false });
        if (up.error) throw up.error;
        const { data: signed } = await supabase.storage.from("vendor-invoices").createSignedUrl(path, 60 * 60 * 24 * 30);
        file_url = signed?.signedUrl ?? null;
      }

      const basic = Number(f.basic_amount || 0);
      const gst = Number(f.gst_amount || 0);
      const payload = {
        vendor_id: vu.vendor_id,
        invoice_no: f.invoice_no.trim(),
        invoice_date: f.invoice_date,
        basic_amount: basic,
        gst_amount: gst,
        total_amount: basic + gst,
        due_date: f.due_date || null,
        po_id: f.po_id || null,
        notes: f.notes || null,
        file_url,
        status: "pending",
        match_status: "unmatched",
        uploaded_by_vendor: true,
      };
      const { error } = await supabase.from("vendor_invoices").insert(payload);
      if (error) throw error;
      toast.success("Invoice uploaded");
      reset(); setOpen(false); onSaved();
    } catch (err: any) {
      toast.error(err.message ?? "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild><Button><Upload className="h-4 w-4 mr-1" /> Upload invoice</Button></DrawerTrigger>
      <DrawerContent>
        <DrawerHeader><DrawerTitle>Upload invoice</DrawerTitle></DrawerHeader>
        <form className="grid gap-3" onSubmit={submit}>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Invoice number *</Label><Input required value={f.invoice_no} onChange={(e) => setF({ ...f, invoice_no: e.target.value })} /></div>
            <div><Label>Invoice date *</Label><Input required type="date" value={f.invoice_date} onChange={(e) => setF({ ...f, invoice_date: e.target.value })} /></div>
          </div>
          <div>
            <Label>Against PO</Label>
            <Select value={f.po_id} onValueChange={(v) => setF({ ...f, po_id: v })}>
              <SelectTrigger><SelectValue placeholder="Optional" /></SelectTrigger>
              <SelectContent>
                {pos.map((p) => <SelectItem key={p.id} value={p.id}>{p.po_no ?? p.id.slice(0,6)} · ₹{Number(p.grand_total ?? 0).toLocaleString("en-IN")}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div><Label>Basic *</Label><Input required type="number" step="0.01" value={f.basic_amount} onChange={(e) => setF({ ...f, basic_amount: e.target.value })} /></div>
            <div><Label>GST</Label><Input type="number" step="0.01" value={f.gst_amount} onChange={(e) => setF({ ...f, gst_amount: e.target.value })} /></div>
            <div><Label>Due date</Label><Input type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></div>
          </div>
          <div><Label>Notes</Label><Textarea rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
          <div>
            <Label>Invoice file (PDF / image)</Label>
            <Input type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </div>
          <DrawerFooter><Button type="submit" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Submit"}</Button></DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
