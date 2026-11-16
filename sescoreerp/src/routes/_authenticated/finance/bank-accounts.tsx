import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ListPageShell } from "@/components/module-skeleton";
import { ResponsiveTable } from "@/components/responsive-table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/_authenticated/finance/bank-accounts")({ component: BankAccountsPage });

const fmt = (n: number | null | undefined) => "₹" + Number(n ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

function BankAccountsPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", bank_name: "", account_no: "", ifsc: "", branch: "", opening_balance: 0 });

  const load = async () => {
    const { data } = await supabase.from("bank_accounts").select("*").order("name");
    setRows(data ?? []);
  };
  useEffect(() => { load(); }, []);

  const save = async () => {
    if (!f.name) return toast.error("Name required");
    const { error } = await supabase.from("bank_accounts").insert(f);
    if (error) return toast.error(error.message);
    toast.success("Bank account added"); setOpen(false); setF({ name: "", bank_name: "", account_no: "", ifsc: "", branch: "", opening_balance: 0 }); load();
  };

  return (
    <ListPageShell title="Bank Accounts" subtitle="Company bank account master used for receipts and payments."
      action={
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-1" /> Add account</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Add bank account</DialogTitle></DialogHeader>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2"><Label>Name (label)</Label><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
              <div><Label>Bank</Label><Input value={f.bank_name} onChange={(e) => setF({ ...f, bank_name: e.target.value })} /></div>
              <div><Label>Branch</Label><Input value={f.branch} onChange={(e) => setF({ ...f, branch: e.target.value })} /></div>
              <div><Label>A/C No</Label><Input value={f.account_no} onChange={(e) => setF({ ...f, account_no: e.target.value })} /></div>
              <div><Label>IFSC</Label><Input value={f.ifsc} onChange={(e) => setF({ ...f, ifsc: e.target.value })} /></div>
              <div className="col-span-2"><Label>Opening balance</Label><Input type="number" value={f.opening_balance} onChange={(e) => setF({ ...f, opening_balance: Number(e.target.value) })} /></div>
            </div>
            <DialogFooter><Button onClick={save}>Save</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      }>
      <ResponsiveTable rows={rows} rowKey={(r) => r.id} empty="No bank accounts yet. Add your first one." columns={[
        { key: "name", header: "Name", cell: (r) => <span className="font-medium">{r.name}</span> },
        { key: "bank", header: "Bank", cell: (r) => r.bank_name ?? "—" },
        { key: "ac", header: "A/C No", cell: (r) => <span className="font-mono text-xs">{r.account_no ?? "—"}</span>, hideOnMobile: true },
        { key: "ifsc", header: "IFSC", cell: (r) => <span className="font-mono text-xs">{r.ifsc ?? "—"}</span>, hideOnMobile: true },
        { key: "ob", header: "Opening", cell: (r) => <span className="font-mono">{fmt(r.opening_balance)}</span> },
        { key: "act", header: "Status", cell: (r) => <Badge variant={r.is_active ? "default" : "outline"}>{r.is_active ? "Active" : "Inactive"}</Badge> },
      ]} />
    </ListPageShell>
  );
}
