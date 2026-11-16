import { createFileRoute, Link } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import { ListPageShell } from "@/components/module-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Loader2, FileText, ChevronRight, Send } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { postPayrollToGL } from "@/lib/gl.functions";

export const Route = createFileRoute("/_authenticated/finance/journal")({
  component: withRoleGate("/finance/journal", JournalPage),
});

interface Entry { id: string; entry_no: string; entry_date: string; narration: string | null; source: string | null; source_id: string | null; status: string; total_debit: number; total_credit: number; }
interface Line { id: string; entry_id: string; account_id: string; debit: number; credit: number; narration: string | null; }
interface Acc { id: string; code: string; name: string; }
interface Run { id: string; period_year: number; period_month: number; status: string; }

const fmt = (n: number) => "₹" + Number(n ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2 });
const monthName = (m: number) => new Date(2000, m - 1, 1).toLocaleString("en", { month: "long" });

function JournalPage() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [accounts, setAccounts] = useState<Record<string, Acc>>({});
  const [runs, setRuns] = useState<Run[]>([]);
  const [postedRunIds, setPostedRunIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const postFn = useServerFn(postPayrollToGL);

  const load = async () => {
    setLoading(true);
    const [{ data: e }, { data: a }, { data: r }] = await Promise.all([
      supabase.from("journal_entries").select("*").order("entry_date", { ascending: false }).limit(200),
      supabase.from("chart_of_accounts").select("id, code, name"),
      supabase.from("payroll_runs").select("id, period_year, period_month, status").in("status", ["approved","paid"]),
    ]);
    setEntries((e ?? []) as Entry[]);
    const accMap: Record<string, Acc> = {}; (a ?? []).forEach((x) => { accMap[x.id] = x as Acc; });
    setAccounts(accMap);
    setRuns((r ?? []) as Run[]);
    const posted = new Set<string>(((e ?? []) as Entry[]).filter((x) => x.source === "payroll" && x.source_id).map((x) => x.source_id as string));
    setPostedRunIds(posted);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const openEntry = async (id: string) => {
    setSelected(id);
    const { data } = await supabase.from("journal_lines").select("*").eq("entry_id", id);
    setLines((data ?? []) as Line[]);
  };

  const postRun = async (runId: string) => {
    setBusy(true);
    try {
      const r = await postFn({ data: { run_id: runId } });
      toast.success(`Posted ${r.entry_no} · ${fmt(r.total_debit)}`);
      load();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const unposted = runs.filter((r) => !postedRunIds.has(r.id));
  const filtered = entries.filter((e) => !search || e.entry_no.toLowerCase().includes(search.toLowerCase()) || (e.narration ?? "").toLowerCase().includes(search.toLowerCase()));

  return (
    <ListPageShell title="Journal Entries" subtitle="Double-entry ledger postings. Approved payroll runs auto-post here.">
      {unposted.length > 0 && (
        <Card className="mb-4 border-amber-300 bg-amber-50/50">
          <CardContent className="p-4">
            <p className="text-sm font-semibold mb-2">Pending payroll runs to post</p>
            <div className="space-y-2">
              {unposted.map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-2">
                  <span className="text-sm">{monthName(r.period_month)} {r.period_year} <Badge variant="outline" className="ml-2 capitalize">{r.status}</Badge></span>
                  <Button size="sm" onClick={() => postRun(r.id)} disabled={busy}><Send className="h-3 w-3 mr-1" /> Post to GL</Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Input placeholder="Search entry no or narration…" value={search} onChange={(e) => setSearch(e.target.value)} className="mb-4 max-w-md" />

      <div className="grid lg:grid-cols-[420px_1fr] gap-4">
        <div className="rounded-lg border bg-card max-h-[70vh] overflow-auto divide-y">
          {loading ? <div className="p-6"><Loader2 className="h-5 w-5 animate-spin" /></div>
            : filtered.length === 0 ? <EmptyState icon={FileText} title="No entries yet" description="Approve a payroll run to create your first journal entry." />
            : filtered.map((e) => (
              <button key={e.id} onClick={() => openEntry(e.id)}
                className={`w-full text-left p-3 hover:bg-muted/50 flex items-center justify-between gap-2 ${selected === e.id ? "bg-muted/60" : ""}`}>
                <div>
                  <p className="font-mono text-xs">{e.entry_no}</p>
                  <p className="text-sm font-medium truncate">{e.narration ?? "—"}</p>
                  <p className="text-xs text-muted-foreground">{e.entry_date} · {e.source ?? "manual"}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold">{fmt(e.total_debit)}</p>
                  <Badge variant={e.status === "posted" ? "default" : "outline"} className="text-[10px] capitalize">{e.status}</Badge>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </button>
            ))}
        </div>
        <div>
          {!selected ? <Card><CardContent className="p-10 text-center text-muted-foreground text-sm">Select an entry to view lines</CardContent></Card>
            : (
              <Card><CardContent className="p-0">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-xs uppercase tracking-wider text-muted-foreground">
                    <tr><th className="p-3 text-left">Account</th><th className="p-3 text-right">Debit</th><th className="p-3 text-right">Credit</th><th className="p-3 text-left">Narration</th></tr>
                  </thead>
                  <tbody className="divide-y">
                    {lines.map((l) => {
                      const a = accounts[l.account_id];
                      return (
                        <tr key={l.id}>
                          <td className="p-3"><span className="font-mono text-xs text-muted-foreground mr-2">{a?.code}</span>{a?.name}</td>
                          <td className="p-3 text-right tabular-nums">{l.debit > 0 ? fmt(l.debit) : "—"}</td>
                          <td className="p-3 text-right tabular-nums">{l.credit > 0 ? fmt(l.credit) : "—"}</td>
                          <td className="p-3 text-xs text-muted-foreground">{l.narration ?? "—"}</td>
                        </tr>
                      );
                    })}
                    <tr className="bg-muted/40 font-semibold">
                      <td className="p-3">Total</td>
                      <td className="p-3 text-right tabular-nums">{fmt(lines.reduce((s, l) => s + Number(l.debit || 0), 0))}</td>
                      <td className="p-3 text-right tabular-nums">{fmt(lines.reduce((s, l) => s + Number(l.credit || 0), 0))}</td>
                      <td></td>
                    </tr>
                  </tbody>
                </table>
              </CardContent></Card>
            )}
          <p className="text-xs text-muted-foreground mt-3"><Link to="/finance/chart-of-accounts" className="underline">Manage chart of accounts →</Link></p>
        </div>
      </div>
    </ListPageShell>
  );
}
