import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ListPageShell } from "@/components/module-skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/finance/reports")({ component: ReportsPage });

const fmt = (n: number) => "₹" + Number(n ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

interface Acc { id: string; code: string; name: string; type: string; }
interface Line { account_id: string; debit: number; credit: number; entry_id: string; }
interface Entry { id: string; entry_date: string; }

function ReportsPage() {
  const [from, setFrom] = useState(new Date(new Date().getFullYear(), 3, 1).toISOString().slice(0, 10)); // FY start Apr 1
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [accounts, setAccounts] = useState<Acc[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [entries, setEntries] = useState<Record<string, string>>({});

  useEffect(() => {
    (async () => {
      const [{ data: a }, { data: e }] = await Promise.all([
        supabase.from("chart_of_accounts").select("id, code, name, type"),
        supabase.from("journal_entries").select("id, entry_date").gte("entry_date", from).lte("entry_date", to),
      ]);
      setAccounts((a ?? []) as Acc[]);
      const eMap: Record<string, string> = {}; (e ?? []).forEach((x: any) => { eMap[x.id] = x.entry_date; });
      setEntries(eMap);
      const ids = (e ?? []).map((x: any) => x.id);
      if (ids.length === 0) { setLines([]); return; }
      const { data: l } = await supabase.from("journal_lines").select("account_id, debit, credit, entry_id").in("entry_id", ids);
      setLines((l ?? []) as Line[]);
    })();
  }, [from, to]);

  const balances = useMemo(() => {
    const map: Record<string, { debit: number; credit: number; net: number }> = {};
    accounts.forEach((a) => { map[a.id] = { debit: 0, credit: 0, net: 0 }; });
    lines.forEach((l) => {
      const m = map[l.account_id]; if (!m) return;
      m.debit += Number(l.debit); m.credit += Number(l.credit);
    });
    accounts.forEach((a) => {
      const m = map[a.id]; const sign = (a.type === "asset" || a.type === "expense") ? 1 : -1;
      m.net = sign * (m.debit - m.credit);
    });
    return map;
  }, [lines, accounts]);

  return (
    <ListPageShell title="Financial Reports" subtitle="Trial Balance, Profit & Loss and Balance Sheet from journal postings.">
      <div className="flex gap-3 mb-4 items-end">
        <div><Label>From</Label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div><Label>To</Label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
      </div>
      <Tabs defaultValue="tb">
        <TabsList><TabsTrigger value="tb">Trial Balance</TabsTrigger><TabsTrigger value="pl">P &amp; L</TabsTrigger><TabsTrigger value="bs">Balance Sheet</TabsTrigger></TabsList>

        <TabsContent value="tb" className="mt-4">
          <Card><CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs uppercase"><tr><th className="p-2 text-left">Code</th><th className="p-2 text-left">Account</th><th className="p-2 text-left">Type</th><th className="p-2 text-right">Debit</th><th className="p-2 text-right">Credit</th></tr></thead>
              <tbody>
                {accounts.sort((a, b) => a.code.localeCompare(b.code)).map((a) => {
                  const b = balances[a.id]; if (!b || (b.debit === 0 && b.credit === 0)) return null;
                  return <tr key={a.id} className="border-t"><td className="p-2 font-mono text-xs">{a.code}</td><td className="p-2">{a.name}</td><td className="p-2 capitalize text-xs">{a.type}</td><td className="p-2 text-right font-mono">{b.debit > 0 ? fmt(b.debit) : "—"}</td><td className="p-2 text-right font-mono">{b.credit > 0 ? fmt(b.credit) : "—"}</td></tr>;
                })}
                <tr className="bg-muted/40 font-semibold border-t"><td colSpan={3} className="p-2">Total</td>
                  <td className="p-2 text-right font-mono">{fmt(Object.values(balances).reduce((s, b) => s + b.debit, 0))}</td>
                  <td className="p-2 text-right font-mono">{fmt(Object.values(balances).reduce((s, b) => s + b.credit, 0))}</td></tr>
              </tbody>
            </table>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="pl" className="mt-4">
          <ReportSection title="Income" type="income" accounts={accounts} balances={balances} signNegate />
          <ReportSection title="Expenses" type="expense" accounts={accounts} balances={balances} />
          <PLNet accounts={accounts} balances={balances} />
        </TabsContent>

        <TabsContent value="bs" className="mt-4">
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <ReportSection title="Assets" type="asset" accounts={accounts} balances={balances} />
            </div>
            <div>
              <ReportSection title="Liabilities" type="liability" accounts={accounts} balances={balances} signNegate />
              <ReportSection title="Equity" type="equity" accounts={accounts} balances={balances} signNegate />
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </ListPageShell>
  );
}

function ReportSection({ title, type, accounts, balances, signNegate }: { title: string; type: string; accounts: Acc[]; balances: Record<string, { debit: number; credit: number; net: number }>; signNegate?: boolean; }) {
  const items = accounts.filter((a) => a.type === type).map((a) => { const n = balances[a.id]?.net ?? 0; return { a, amt: signNegate ? -n : n }; }).filter((x) => Math.abs(x.amt) > 0.01);
  const total = items.reduce((s, x) => s + x.amt, 0);
  return (
    <Card className="mb-3"><CardContent className="p-0">
      <div className="p-2 bg-muted/40 font-semibold text-sm">{title}</div>
      <table className="w-full text-sm">
        <tbody>
          {items.length === 0 ? <tr><td className="p-3 text-muted-foreground text-xs">No activity</td></tr> :
            items.map(({ a, amt }) => <tr key={a.id} className="border-t"><td className="p-2"><span className="font-mono text-xs text-muted-foreground mr-2">{a.code}</span>{a.name}</td><td className="p-2 text-right font-mono">{fmt(amt)}</td></tr>)}
          <tr className="bg-muted/30 font-semibold border-t"><td className="p-2">Total {title}</td><td className="p-2 text-right font-mono">{fmt(total)}</td></tr>
        </tbody>
      </table>
    </CardContent></Card>
  );
}

function PLNet({ accounts, balances }: { accounts: Acc[]; balances: Record<string, { net: number; debit: number; credit: number }>; }) {
  const income = accounts.filter((a) => a.type === "income").reduce((s, a) => s + (-(balances[a.id]?.net ?? 0)), 0);
  const expense = accounts.filter((a) => a.type === "expense").reduce((s, a) => s + (balances[a.id]?.net ?? 0), 0);
  const net = income - expense;
  return (
    <Card className={net >= 0 ? "border-emerald-500/40 bg-emerald-500/5" : "border-rose-500/40 bg-rose-500/5"}>
      <CardContent className="p-3 flex justify-between items-center"><div className="text-sm font-medium">Net Profit / (Loss)</div><div className="text-xl font-bold font-mono">{fmt(net)}</div></CardContent>
    </Card>
  );
}
