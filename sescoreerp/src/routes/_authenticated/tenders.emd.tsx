import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ArrowLeft, Plus, AlertTriangle, Wallet, Building2, RotateCcw, Pencil } from "lucide-react";
import { format, differenceInDays } from "date-fns";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/tenders/emd")({
  component: EmdTracker,
});

const BLANK = { instrument_type: "EMD", status: "active" } as any;

function EmdTracker() {
  const [rows, setRows] = useState<any[]>([]);
  const [tenders, setTenders] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<any>(BLANK);
  const [refundFor, setRefundFor] = useState<any | null>(null);

  async function load() {
    const [{ data: r }, { data: t }] = await Promise.all([
      supabase.from("tender_emd_bg").select("*").order("validity_date", { ascending: true }),
      supabase.from("tenders").select("id,title,tender_no_external,submission_deadline"),
    ]);
    setRows(r ?? []);
    setTenders(t ?? []);
  }
  useEffect(() => { load(); }, []);

  const tenderMap = useMemo(() => new Map(tenders.map((t) => [t.id, t])), [tenders]);

  async function save() {
    if (!form.tender_id) return toast.error("Select a tender");
    const payload = { ...form };
    if (payload.amount === "") payload.amount = null;
    const { error } = editing
      ? await supabase.from("tender_emd_bg").update(payload).eq("id", editing)
      : await supabase.from("tender_emd_bg").insert(payload);
    if (error) return toast.error(error.message);
    toast.success(editing ? "Updated" : "Instrument added");
    setShowForm(false); setEditing(null); setForm(BLANK); load();
  }

  function openEdit(r: any) {
    setEditing(r.id); setForm(r); setShowForm(true);
  }

  async function saveRefund() {
    if (!refundFor) return;
    const { error } = await supabase.from("tender_emd_bg").update({
      refund_requested_on: refundFor.refund_requested_on || null,
      refund_received_on: refundFor.refund_received_on || null,
      refund_amount: refundFor.refund_amount ? Number(refundFor.refund_amount) : null,
      refund_reference: refundFor.refund_reference || null,
      status: refundFor.refund_received_on ? "refunded" : refundFor.refund_requested_on ? "refund_pending" : refundFor.status,
    }).eq("id", refundFor.id);
    if (error) return toast.error(error.message);
    toast.success("Refund updated"); setRefundFor(null); load();
  }

  async function markReleased(id: string) {
    const { error } = await supabase.from("tender_emd_bg").update({ status: "released", released_on: new Date().toISOString().slice(0, 10) }).eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Marked released"); load(); }
  }

  // ---- Analytics ----
  const today = new Date();
  const active = rows.filter((r) => r.status === "active");
  const totalLocked = active.reduce((s, r) => s + Number(r.amount ?? 0), 0);
  const expiringSoon = active.filter((r) => {
    if (!r.validity_date) return false;
    const d = differenceInDays(new Date(r.validity_date), today);
    return d >= 0 && d <= 30;
  });
  const expired = active.filter((r) => r.validity_date && differenceInDays(new Date(r.validity_date), today) < 0);
  const pendingRefund = rows.filter((r) => r.status === "refund_pending" || (r.refund_requested_on && !r.refund_received_on));
  const refundedYTD = rows.filter((r) => r.refund_received_on && new Date(r.refund_received_on).getFullYear() === today.getFullYear())
    .reduce((s, r) => s + Number(r.refund_amount ?? r.amount ?? 0), 0);

  // ---- Bank register grouping ----
  const banks = useMemo(() => {
    const map = new Map<string, any>();
    for (const r of rows) {
      const key = (r.bank_name || "(unspecified)").trim();
      if (!map.has(key)) map.set(key, { bank: key, count: 0, active: 0, locked: 0, refunded: 0, items: [] });
      const b = map.get(key);
      b.count += 1;
      b.items.push(r);
      if (r.status === "active") { b.active += 1; b.locked += Number(r.amount ?? 0); }
      if (r.refund_received_on) b.refunded += Number(r.refund_amount ?? r.amount ?? 0);
    }
    return Array.from(map.values()).sort((a, b) => b.locked - a.locked);
  }, [rows]);

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" asChild><Link to="/tenders"><ArrowLeft className="h-4 w-4 mr-1" />Back</Link></Button>
      <div className="flex justify-between items-center flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-semibold">EMD / Bank Guarantee Tracker</h1>
          <p className="text-sm text-muted-foreground">Lifecycle: arranged → active → released/refunded.</p>
        </div>
        <Button size="sm" onClick={() => { setEditing(null); setForm(BLANK); setShowForm(!showForm); }}><Plus className="h-4 w-4 mr-1" />Add instrument</Button>
      </div>

      {/* KPI cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <Stat icon={Wallet} label="Active locked" value={`₹${totalLocked.toLocaleString("en-IN")}`} />
        <Stat icon={AlertTriangle} label="Expiring ≤30d" value={expiringSoon.length} tone={expiringSoon.length ? "warn" : ""} />
        <Stat icon={AlertTriangle} label="Expired" value={expired.length} tone={expired.length ? "danger" : ""} />
        <Stat icon={RotateCcw} label="Refund pending" value={pendingRefund.length} />
        <Stat icon={RotateCcw} label="Refunded YTD" value={`₹${refundedYTD.toLocaleString("en-IN")}`} />
      </div>

      {/* Expiry alert banner */}
      {(expiringSoon.length > 0 || expired.length > 0) && (
        <Card className="p-3 border-amber-500/40 bg-amber-50 dark:bg-amber-950/20">
          <div className="flex items-start gap-2 text-sm">
            <AlertTriangle className="h-4 w-4 mt-0.5 text-amber-600" />
            <div className="flex-1">
              <div className="font-medium">{expiringSoon.length + expired.length} instrument(s) need attention</div>
              <ul className="mt-1 space-y-0.5">
                {[...expired, ...expiringSoon].slice(0, 5).map((r) => {
                  const days = r.validity_date ? differenceInDays(new Date(r.validity_date), today) : null;
                  const t = tenderMap.get(r.tender_id);
                  return (
                    <li key={r.id} className="text-xs">
                      <Badge variant="outline" className="mr-1">{r.instrument_type}</Badge>
                      {t ? <Link to="/tenders/$tenderId" params={{ tenderId: r.tender_id }} className="hover:underline">{t.title}</Link> : "—"}
                      {" • "}{r.bank_name || "Bank ?"}{" • "}
                      <span className={days != null && days < 0 ? "text-rose-600 font-medium" : "text-amber-700 font-medium"}>
                        {days != null && days < 0 ? `${Math.abs(days)}d expired` : `${days}d left`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </Card>
      )}

      {/* Add / edit form */}
      {showForm && (
        <Card className="p-4 space-y-2">
          <div className="grid sm:grid-cols-3 gap-2">
            <select className="h-9 rounded-md border bg-background px-2 text-sm" value={form.tender_id ?? ""} onChange={(e) => setForm({ ...form, tender_id: e.target.value })}>
              <option value="">Select tender...</option>
              {tenders.map((t) => <option key={t.id} value={t.id}>{t.tender_no_external ? `#${t.tender_no_external} ` : ""}{t.title}</option>)}
            </select>
            <select className="h-9 rounded-md border bg-background px-2 text-sm" value={form.instrument_type} onChange={(e) => setForm({ ...form, instrument_type: e.target.value })}>
              <option value="EMD">EMD</option>
              <option value="BG">Bank Guarantee</option>
              <option value="PBG">Performance BG</option>
              <option value="DD">Demand Draft</option>
              <option value="FDR">FDR</option>
            </select>
            <input className="h-9 rounded-md border bg-background px-2 text-sm" placeholder="Reference no" value={form.reference_no ?? ""} onChange={(e) => setForm({ ...form, reference_no: e.target.value })} />
            <input className="h-9 rounded-md border bg-background px-2 text-sm" placeholder="Bank" value={form.bank_name ?? ""} onChange={(e) => setForm({ ...form, bank_name: e.target.value })} />
            <input type="number" className="h-9 rounded-md border bg-background px-2 text-sm" placeholder="Amount" value={form.amount ?? ""} onChange={(e) => setForm({ ...form, amount: e.target.value === "" ? "" : Number(e.target.value) })} />
            <input type="date" className="h-9 rounded-md border bg-background px-2 text-sm" placeholder="Issue" value={form.issue_date ?? ""} onChange={(e) => setForm({ ...form, issue_date: e.target.value })} />
            <input type="date" className="h-9 rounded-md border bg-background px-2 text-sm" placeholder="Validity" value={form.validity_date ?? ""} onChange={(e) => setForm({ ...form, validity_date: e.target.value })} />
            <input type="date" className="h-9 rounded-md border bg-background px-2 text-sm" placeholder="Expected return" value={form.expected_return_date ?? ""} onChange={(e) => setForm({ ...form, expected_return_date: e.target.value })} />
            <input className="h-9 rounded-md border bg-background px-2 text-sm" placeholder="Beneficiary" value={form.beneficiary ?? ""} onChange={(e) => setForm({ ...form, beneficiary: e.target.value })} />
            <input className="h-9 rounded-md border bg-background px-2 text-sm sm:col-span-3" placeholder="Remarks" value={form.remarks ?? ""} onChange={(e) => setForm({ ...form, remarks: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => { setShowForm(false); setEditing(null); }}>Cancel</Button>
            <Button size="sm" onClick={save}>{editing ? "Update" : "Save"}</Button>
          </div>
        </Card>
      )}

      <Tabs defaultValue="all">
        <TabsList>
          <TabsTrigger value="all">All ({rows.length})</TabsTrigger>
          <TabsTrigger value="expiring">Expiring / Expired ({expiringSoon.length + expired.length})</TabsTrigger>
          <TabsTrigger value="refunds">Refunds ({pendingRefund.length})</TabsTrigger>
          <TabsTrigger value="register"><Building2 className="h-3.5 w-3.5 mr-1" />Bank Register</TabsTrigger>
        </TabsList>

        <TabsContent value="all">
          <InstrumentTable rows={rows} tenderMap={tenderMap} onEdit={openEdit} onRefund={(r: any) => setRefundFor({ ...r })} onRelease={markReleased} />
        </TabsContent>
        <TabsContent value="expiring">
          <InstrumentTable rows={[...expired, ...expiringSoon]} tenderMap={tenderMap} onEdit={openEdit} onRefund={(r: any) => setRefundFor({ ...r })} onRelease={markReleased} />
        </TabsContent>
        <TabsContent value="refunds">
          <InstrumentTable rows={pendingRefund} tenderMap={tenderMap} onEdit={openEdit} onRefund={(r: any) => setRefundFor({ ...r })} onRelease={markReleased} showRefundCols />
        </TabsContent>
        <TabsContent value="register">
          <Card className="p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr><th className="text-left p-3">Bank</th><th className="text-right p-3">Instruments</th><th className="text-right p-3">Active</th><th className="text-right p-3">Active value</th><th className="text-right p-3">Refunded total</th></tr>
              </thead>
              <tbody>
                {banks.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">No data.</td></tr>}
                {banks.map((b) => (
                  <tr key={b.bank} className="border-t">
                    <td className="p-3 font-medium">{b.bank}</td>
                    <td className="p-3 text-right">{b.count}</td>
                    <td className="p-3 text-right">{b.active}</td>
                    <td className="p-3 text-right tabular-nums">₹{b.locked.toLocaleString("en-IN")}</td>
                    <td className="p-3 text-right tabular-nums text-emerald-700">₹{b.refunded.toLocaleString("en-IN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Refund dialog */}
      {refundFor && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={() => setRefundFor(null)}>
          <Card className="p-4 w-full max-w-md space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-semibold">Refund tracking</h3>
            <p className="text-xs text-muted-foreground">{refundFor.instrument_type} • {refundFor.reference_no || "no ref"} • ₹{Number(refundFor.amount ?? 0).toLocaleString("en-IN")}</p>
            <div className="space-y-2">
              <label className="text-xs">Refund requested on</label>
              <input type="date" className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={refundFor.refund_requested_on ?? ""} onChange={(e) => setRefundFor({ ...refundFor, refund_requested_on: e.target.value })} />
              <label className="text-xs">Refund received on</label>
              <input type="date" className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={refundFor.refund_received_on ?? ""} onChange={(e) => setRefundFor({ ...refundFor, refund_received_on: e.target.value })} />
              <label className="text-xs">Refund amount</label>
              <input type="number" className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={refundFor.refund_amount ?? ""} onChange={(e) => setRefundFor({ ...refundFor, refund_amount: e.target.value })} />
              <label className="text-xs">Refund reference (UTR / cheque)</label>
              <input className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={refundFor.refund_reference ?? ""} onChange={(e) => setRefundFor({ ...refundFor, refund_reference: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setRefundFor(null)}>Cancel</Button>
              <Button size="sm" onClick={saveRefund}>Save</Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

function Stat({ icon: Icon, label, value, tone }: any) {
  const toneCls = tone === "danger" ? "text-rose-600" : tone === "warn" ? "text-amber-600" : "";
  return (
    <Card className="p-3">
      <div className="flex items-center gap-2 text-xs text-muted-foreground"><Icon className="h-3.5 w-3.5" />{label}</div>
      <div className={`text-xl font-semibold mt-1 ${toneCls}`}>{value}</div>
    </Card>
  );
}

function InstrumentTable({ rows, tenderMap, onEdit, onRefund, onRelease, showRefundCols }: any) {
  const today = new Date();
  return (
    <Card className="p-0 overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-muted/50">
          <tr>
            <th className="text-left p-3">Tender</th>
            <th className="text-left p-3">Type</th>
            <th className="text-left p-3">Ref</th>
            <th className="text-left p-3">Bank</th>
            <th className="text-right p-3">Amount</th>
            <th className="text-left p-3">Validity</th>
            <th className="text-left p-3">Status</th>
            {showRefundCols && <th className="text-left p-3">Refund</th>}
            <th className="p-3"></th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={showRefundCols ? 9 : 8} className="p-6 text-center text-muted-foreground">No instruments.</td></tr>}
          {rows.map((r: any) => {
            const days = r.validity_date ? differenceInDays(new Date(r.validity_date), today) : null;
            const expSoon = days != null && days <= 30 && days >= 0;
            const expired = days != null && days < 0;
            const t = tenderMap.get(r.tender_id);
            return (
              <tr key={r.id} className="border-t">
                <td className="p-3">{t ? <Link to="/tenders/$tenderId" params={{ tenderId: r.tender_id }} className="text-primary hover:underline">{t.title}</Link> : r.tender_id}</td>
                <td className="p-3"><Badge variant="outline">{r.instrument_type}</Badge></td>
                <td className="p-3">{r.reference_no || "—"}</td>
                <td className="p-3">{r.bank_name || "—"}</td>
                <td className="p-3 text-right tabular-nums">{r.amount ? `₹${Number(r.amount).toLocaleString("en-IN")}` : "—"}</td>
                <td className="p-3">
                  {r.validity_date ? format(new Date(r.validity_date), "dd MMM yyyy") : "—"}
                  {expSoon && <Badge className="ml-2 bg-amber-500 hover:bg-amber-500">{days}d left</Badge>}
                  {expired && <Badge className="ml-2 bg-rose-600 hover:bg-rose-600">Expired</Badge>}
                </td>
                <td className="p-3"><Badge variant={r.status === "active" ? "default" : "secondary"}>{r.status}</Badge></td>
                {showRefundCols && (
                  <td className="p-3 text-xs">
                    {r.refund_requested_on && <div>Req: {format(new Date(r.refund_requested_on), "dd MMM")}</div>}
                    {r.refund_received_on && <div className="text-emerald-700">Recv: {format(new Date(r.refund_received_on), "dd MMM")}</div>}
                    {r.refund_reference && <div className="text-muted-foreground">{r.refund_reference}</div>}
                  </td>
                )}
                <td className="p-3 flex gap-1">
                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => onEdit(r)} title="Edit"><Pencil className="h-3.5 w-3.5" /></Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => onRefund(r)} title="Refund"><RotateCcw className="h-3.5 w-3.5" /></Button>
                  {r.status === "active" && <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => onRelease(r.id)}>Release</Button>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}
