import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { ShieldCheck, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { fmtINR } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/subcontractors/retention")({ component: GlobalRetention });

const REASONS = ["completion", "dlp_expiry", "partial", "other"] as const;

function GlobalRetention() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [subId, setSubId] = useState<string>("all");
  const [hideZero, setHideZero] = useState(true);
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<any>(null);

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["global-retention"],
    queryFn: async () =>
      (await supabase
        .from("v_sc_retention_balance")
        .select("*,vendors:subcontractor_id(name),projects:project_id(name),work_orders:wo_id(wo_no,status)")
      ).data ?? [],
  });
  const { data: subs = [] } = useQuery({
    queryKey: ["ret-sub-filter"],
    queryFn: async () => (await supabase.from("vendors").select("id,name").eq("is_subcontractor", true).order("name")).data ?? [],
  });

  const filtered = useMemo(() => (rows as any[]).filter((r) => {
    if (hideZero && Number(r.retention_balance ?? 0) <= 0) return false;
    if (subId !== "all" && r.subcontractor_id !== subId) return false;
    if (q && !`${r.work_orders?.wo_no ?? ""} ${r.vendors?.name ?? ""} ${r.projects?.name ?? ""}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  }), [rows, q, subId, hideZero]);

  const totals = filtered.reduce((acc, r) => ({
    held: acc.held + Number(r.retention_held || 0),
    released: acc.released + Number(r.retention_released || 0),
    bal: acc.bal + Number(r.retention_balance || 0),
  }), { held: 0, released: 0, bal: 0 });

  const bySub = useMemo(() => {
    const map = new Map<string, { name: string; bal: number; count: number }>();
    for (const r of filtered) {
      const key = r.subcontractor_id ?? "_";
      const cur = map.get(key) ?? { name: r.vendors?.name ?? "—", bal: 0, count: 0 };
      cur.bal += Number(r.retention_balance || 0);
      cur.count += 1;
      map.set(key, cur);
    }
    return Array.from(map.entries()).map(([id, v]) => ({ id, ...v })).sort((a, b) => b.bal - a.bal);
  }, [filtered]);

  function openRelease(r: any) {
    setEdit({
      wo_id: r.wo_id,
      subcontractor_id: r.subcontractor_id,
      project_id: r.project_id,
      release_date: new Date().toISOString().slice(0, 10),
      amount: Number(r.retention_balance || 0),
      reason: "completion",
      _wo_no: r.work_orders?.wo_no,
      _vendor: r.vendors?.name,
      _max: Number(r.retention_balance || 0),
    });
    setOpen(true);
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!Number(edit.amount)) throw new Error("Amount required");
      if (Number(edit.amount) > edit._max + 0.01) throw new Error(`Amount exceeds balance (${fmtINR(edit._max)})`);
      const { error } = await supabase.from("sc_retention_releases").insert({
        wo_id: edit.wo_id,
        subcontractor_id: edit.subcontractor_id,
        project_id: edit.project_id,
        release_date: edit.release_date,
        amount: Number(edit.amount),
        reason: edit.reason,
        reference: edit.reference || null,
        notes: edit.notes || null,
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Retention released"); setOpen(false); qc.invalidateQueries({ queryKey: ["global-retention"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div>
      <PageHeader title="Retention liability" subtitle="Outstanding retention held across all subcontractors and projects" />
      <div className="grid grid-cols-3 gap-3 mb-3">
        <Stat label="Total held">{fmtINR(totals.held)}</Stat>
        <Stat label="Released">{fmtINR(totals.released)}</Stat>
        <Stat label="Outstanding" highlight>{fmtINR(totals.bal)}</Stat>
      </div>

      {bySub.length > 0 && (
        <Card className="mb-3">
          <CardContent className="p-3">
            <div className="text-xs font-semibold text-muted-foreground mb-2">By subcontractor (top 5)</div>
            <div className="grid gap-1">
              {bySub.slice(0, 5).map((s) => (
                <div key={s.id} className="flex items-center justify-between text-sm border-b last:border-0 py-1">
                  <span>{s.name} <span className="text-xs text-muted-foreground">· {s.count} WO{s.count !== 1 ? "s" : ""}</span></span>
                  <span className="font-mono font-semibold">{fmtINR(s.bal)}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-8" placeholder="Search WO, vendor, project…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="h-9 rounded-md border bg-background px-2 text-sm" value={subId} onChange={(e) => setSubId(e.target.value)}>
          <option value="all">All subcontractors</option>
          {(subs as any[]).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <input type="checkbox" checked={hideZero} onChange={(e) => setHideZero(e.target.checked)} /> Hide zero balances
        </label>
      </div>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs">
              <tr><th className="text-left p-2">WO</th><th className="text-left p-2">Project</th><th className="text-left p-2">Subcontractor</th><th className="text-right p-2">Held</th><th className="text-right p-2">Released</th><th className="text-right p-2">Outstanding</th><th className="text-left p-2">WO status</th><th className="p-2"></th></tr>
            </thead>
            <tbody>
              {isLoading ? <tr><td colSpan={8} className="p-4 text-center text-muted-foreground">Loading…</td></tr>
                : !filtered.length ? <tr><td colSpan={8} className="p-4 text-center text-muted-foreground">No retention liability.</td></tr>
                : filtered.map((r) => (
                  <tr key={r.wo_id} className="border-t hover:bg-accent/30">
                    <td className="p-2 font-mono"><Link to="/work-orders/$woId" params={{ woId: r.wo_id }} className="hover:underline">{r.work_orders?.wo_no}</Link></td>
                    <td className="p-2 text-xs">{r.projects?.name ?? "—"}</td>
                    <td className="p-2">{r.vendors?.name ?? "—"}</td>
                    <td className="p-2 text-right font-mono">{fmtINR(r.retention_held)}</td>
                    <td className="p-2 text-right font-mono">{fmtINR(r.retention_released)}</td>
                    <td className="p-2 text-right font-mono font-semibold">{fmtINR(r.retention_balance)}</td>
                    <td className="p-2"><Badge variant="outline" className="capitalize">{r.work_orders?.status ?? "—"}</Badge></td>
                    <td className="p-2 text-right">
                      <Button size="sm" variant="outline" disabled={Number(r.retention_balance ?? 0) <= 0} onClick={() => openRelease(r)}>
                        <ShieldCheck className="h-3.5 w-3.5 mr-1" />Release
                      </Button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>Release retention</DrawerTitle></DrawerHeader>
          <DrawerBody>
            {edit && (
              <div className="space-y-3">
                <div className="text-xs text-muted-foreground">{edit._vendor} · WO {edit._wo_no} · max {fmtINR(edit._max)}</div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label className="text-xs">Release date</Label><Input type="date" value={edit.release_date} onChange={(e) => setEdit({ ...edit, release_date: e.target.value })} /></div>
                  <div><Label className="text-xs">Amount</Label><Input type="number" step="0.01" value={edit.amount} onChange={(e) => setEdit({ ...edit, amount: e.target.value })} /></div>
                  <div><Label className="text-xs">Reason</Label>
                    <select className="w-full h-9 rounded-md border bg-background px-2 text-sm capitalize" value={edit.reason} onChange={(e) => setEdit({ ...edit, reason: e.target.value })}>
                      {REASONS.map((r) => <option key={r} value={r}>{r.replace("_", " ")}</option>)}
                    </select>
                  </div>
                  <div><Label className="text-xs">Reference</Label><Input value={edit.reference ?? ""} onChange={(e) => setEdit({ ...edit, reference: e.target.value })} /></div>
                </div>
                <div><Label className="text-xs">Notes</Label><Input value={edit.notes ?? ""} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></div>
              </div>
            )}
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>
              {save.isPending ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <ShieldCheck className="h-4 w-4 mr-1" />}Release
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function Stat({ label, children, highlight }: { label: string; children: React.ReactNode; highlight?: boolean }) {
  return <Card><CardContent className="p-3"><div className="text-xs text-muted-foreground">{label}</div><div className={`mt-1 text-lg font-semibold font-mono ${highlight ? "text-primary" : ""}`}>{children}</div></CardContent></Card>;
}
