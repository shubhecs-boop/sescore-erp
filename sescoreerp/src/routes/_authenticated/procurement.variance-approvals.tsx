import { createFileRoute, Link } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useMemo, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ArrowLeft, RefreshCw, ShieldCheck, Search } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  ApprovalRequestRow, STATUS_META, decide, listPendingRequests,
} from "@/lib/approvals/variance";
import { VarianceDecisionDialog } from "@/components/procurement/VarianceDecisionDialog";

export const Route = createFileRoute("/_authenticated/procurement/variance-approvals")({
  component: withRoleGate("/procurement/variance-approvals", VarianceApprovalsQueue),
});

const inr = (n: number) =>
  `₹${(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

interface Row {
  req: ApprovalRequestRow;
  invoice: any;
  vendor: any | null;
  po: any | null;
  raisedByName: string;
}

function VarianceApprovalsQueue() {
  const { user, hasRole } = useAuth();
  const canDecide = hasRole(["super_admin", "admin", "accounts"]);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<"pending" | "mine" | "all">("pending");
  const [decideTarget, setDecideTarget] = useState<{ row: Row; mode: "approved" | "rejected" | "changes_requested" } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const reqs = await listPendingRequests();
      const invIds = Array.from(new Set(reqs.map((r) => r.entity_id)));
      const userIds = Array.from(new Set(reqs.map((r) => r.raised_by).filter(Boolean) as string[]));
      const [{ data: invs }, { data: profs }] = await Promise.all([
        invIds.length
          ? supabase.from("vendor_invoices").select("*, vendors(id,name), po:po_id(id,po_no,grand_total)").in("id", invIds)
          : Promise.resolve({ data: [] } as any),
        userIds.length
          ? supabase.from("profiles").select("id,full_name,email").in("id", userIds)
          : Promise.resolve({ data: [] } as any),
      ]);
      const invMap = new Map<string, any>((invs ?? []).map((i: any) => [i.id, i]));
      const profMap = new Map<string, any>((profs ?? []).map((p: any) => [p.id, p]));
      const next: Row[] = reqs.map((req) => {
        const inv = invMap.get(req.entity_id);
        const profile = req.raised_by ? profMap.get(req.raised_by) : null;
        return {
          req,
          invoice: inv ?? { id: req.entity_id, invoice_no: "(deleted)", invoice_date: req.raised_at, total_amount: 0, vendor_id: null, po_id: null, vendors: null, po: null },
          vendor: inv?.vendors ?? null,
          po: inv?.po ?? null,
          raisedByName: profile?.full_name || profile?.email || "User",
        };
      });
      setRows(next);
    } catch (e: any) {
      toast.error(e.message ?? "Failed to load");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (tab === "pending" && r.req.status !== "pending") return false;
      if (tab === "mine" && r.req.raised_by !== user?.id) return false;
      if (!q) return true;
      const hay = `${r.invoice.invoice_no ?? ""} ${r.vendor?.name ?? ""} ${r.po?.po_no ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [rows, search, tab, user?.id]);

  const counts = useMemo(() => ({
    pending: rows.filter((r) => r.req.status === "pending").length,
    mine: rows.filter((r) => r.req.raised_by === user?.id).length,
    all: rows.length,
  }), [rows, user?.id]);

  const handleDecide = async (note: string) => {
    if (!decideTarget || !user) return;
    setBusy(true);
    try {
      await decide({
        requestId: decideTarget.row.req.id,
        invoiceId: decideTarget.row.invoice.id,
        decision: decideTarget.mode,
        comment: note,
        userId: user.id,
      });
      toast.success(`Variance ${decideTarget.mode === "changes_requested" ? "sent back" : decideTarget.mode}`);
      setDecideTarget(null);
      await load();
    } catch (e: any) {
      toast.error(e.message ?? "Failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <Button asChild size="sm" variant="ghost">
            <Link to="/procurement/aging"><ArrowLeft className="w-4 h-4 mr-1" />Back to Aging</Link>
          </Button>
          <div>
            <div className="flex items-center gap-2"><ShieldCheck className="w-5 h-5" /><h1 className="text-2xl font-bold tracking-tight">Variance approvals</h1></div>
            <div className="text-sm text-muted-foreground">Accounts review queue for 3-way match variances.</div>
          </div>
        </div>
        <Button size="sm" variant="outline" onClick={load} disabled={loading}>
          <RefreshCw className={`w-4 h-4 mr-1 ${loading ? "animate-spin" : ""}`} />Refresh
        </Button>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-2 top-2.5 w-4 h-4 text-muted-foreground" />
        <Input className="pl-8" placeholder="Search invoice / vendor / PO" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as any)}>
        <TabsList>
          <TabsTrigger value="pending">Pending <Badge variant="secondary" className="ml-2">{counts.pending}</Badge></TabsTrigger>
          <TabsTrigger value="mine">My submissions <Badge variant="secondary" className="ml-2">{counts.mine}</Badge></TabsTrigger>
          <TabsTrigger value="all">All <Badge variant="secondary" className="ml-2">{counts.all}</Badge></TabsTrigger>
        </TabsList>

        <TabsContent value={tab} className="mt-4">
          <Card className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="text-left p-3">Invoice</th>
                  <th className="text-left p-3">Vendor</th>
                  <th className="text-left p-3">PO</th>
                  <th className="text-right p-3">Invoice total</th>
                  <th className="text-right p-3">PO total</th>
                  <th className="text-right p-3">Variance</th>
                  <th className="text-left p-3">Raised</th>
                  <th className="text-left p-3">Status</th>
                  {canDecide && <th className="text-right p-3">Action</th>}
                </tr>
              </thead>
              <tbody>
                {!loading && filtered.length === 0 && (
                  <tr><td colSpan={canDecide ? 9 : 8} className="p-8 text-center text-muted-foreground">No requests.</td></tr>
                )}
                {filtered.map((r) => {
                  const meta = STATUS_META[r.req.status] ?? { label: r.req.status, cls: "bg-muted" };
                  const variance = Number(r.invoice.total_amount || 0) - Number(r.po?.grand_total || 0);
                  return (
                    <tr key={r.req.id} className="border-t">
                      <td className="p-3">
                        <Link to="/procurement/invoice/$invoiceId" params={{ invoiceId: r.invoice.id }} className="font-medium text-primary hover:underline">
                          {r.invoice.invoice_no}
                        </Link>
                      </td>
                      <td className="p-3">{r.vendor?.name ?? "—"}</td>
                      <td className="p-3">{r.po?.po_no ?? "—"}</td>
                      <td className="p-3 text-right tabular-nums">{inr(Number(r.invoice.total_amount || 0))}</td>
                      <td className="p-3 text-right tabular-nums">{r.po ? inr(Number(r.po.grand_total)) : "—"}</td>
                      <td className={`p-3 text-right tabular-nums ${Math.abs(variance) > 1 ? "text-destructive font-semibold" : ""}`}>
                        {r.po ? `${variance >= 0 ? "+" : ""}${inr(variance)}` : "—"}
                      </td>
                      <td className="p-3">
                        <div>{r.raisedByName}</div>
                        <div className="text-xs text-muted-foreground">{r.req.raised_at ? format(new Date(r.req.raised_at), "dd MMM yyyy HH:mm") : ""}</div>
                      </td>
                      <td className="p-3"><Badge className={meta.cls}>{meta.label}</Badge></td>
                      {canDecide && (
                        <td className="p-3 text-right whitespace-nowrap space-x-1">
                          {r.req.status === "pending" ? (
                            <>
                              <Button size="sm" onClick={() => setDecideTarget({ row: r, mode: "approved" })}>Approve</Button>
                              <Button size="sm" variant="outline" onClick={() => setDecideTarget({ row: r, mode: "changes_requested" })}>Changes</Button>
                              <Button size="sm" variant="destructive" onClick={() => setDecideTarget({ row: r, mode: "rejected" })}>Reject</Button>
                            </>
                          ) : (
                            <Button size="sm" variant="ghost" asChild>
                              <Link to="/procurement/invoice/$invoiceId" params={{ invoiceId: r.invoice.id }}>View</Link>
                            </Button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        </TabsContent>
      </Tabs>

      <VarianceDecisionDialog
        open={decideTarget !== null}
        onOpenChange={(v) => { if (!v) setDecideTarget(null); }}
        mode={decideTarget?.mode ?? "approved"}
        onConfirm={handleDecide}
        busy={busy}
      />
    </div>
  );
}
