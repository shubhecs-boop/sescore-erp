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
import { Plus, Wallet, TrendingDown } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/hrms/loans")({ component: LoansPage });

type Form = { employee_id: string; loan_type: string; principal: string; interest_rate: string; tenure_months: string; start_month: string; reason: string };
const empty: Form = { employee_id: "", loan_type: "salary_advance", principal: "", interest_rate: "0", tenure_months: "6", start_month: new Date().toISOString().slice(0,7) + "-01", reason: "" };

function calcEmi(p: number, r: number, n: number) {
  if (!n) return 0;
  if (!r) return p / n;
  const m = r / 12 / 100;
  return (p * m * Math.pow(1 + m, n)) / (Math.pow(1 + m, n) - 1);
}

function LoansPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(empty);

  const { data = [], isLoading } = useQuery({
    queryKey: ["loans"],
    queryFn: async () => (await supabase.from("employee_loans").select("*,employees(name:full_name)").order("created_at", { ascending: false }).limit(500)).data ?? [],
  });
  const { data: employees = [] } = useQuery({ queryKey: ["emp-min"], queryFn: async () => (await supabase.from("employees").select("id,name:full_name").order("full_name")).data ?? [] });

  const create = useMutation({
    mutationFn: async (f: Form) => {
      if (!f.employee_id) throw new Error("Employee required");
      const p = Number(f.principal); const n = Number(f.tenure_months); const r = Number(f.interest_rate);
      if (!p || !n) throw new Error("Principal and tenure required");
      const emi = Math.round(calcEmi(p, r, n) * 100) / 100;
      const { error } = await supabase.from("employee_loans").insert({
        employee_id: f.employee_id, loan_type: f.loan_type, principal: p, interest_rate: r, tenure_months: n,
        emi_amount: emi, outstanding: p, start_month: f.start_month, reason: f.reason || null, status: "pending",
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Loan recorded"); setOpen(false); setForm(empty); qc.invalidateQueries({ queryKey: ["loans"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const approve = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("employee_loans").update({ status: "active" }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Activated"); qc.invalidateQueries({ queryKey: ["loans"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const totalOutstanding = (data as any[]).reduce((s, r) => s + Number(r.outstanding || 0), 0);
  const monthlyEmi = (data as any[]).filter((r) => r.status === "active").reduce((s, r) => s + Number(r.emi_amount || 0), 0);

  return (
    <div>
      <PageHeader title="Salary Advances & Loans" subtitle="Track loans with EMI deduction schedule."
        action={<Button onClick={() => { setForm(empty); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />New loan</Button>} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Kpi label="Active loans" value={(data as any[]).filter((r) => r.status === "active").length} icon={Wallet} />
        <Kpi label="Outstanding ₹" value={totalOutstanding.toLocaleString("en-IN")} icon={Wallet} />
        <Kpi label="Monthly EMI ₹" value={monthlyEmi.toLocaleString("en-IN")} icon={TrendingDown} accent />
        <Kpi label="Closed" value={(data as any[]).filter((r) => r.status === "closed").length} icon={Wallet} />
      </div>

      <ResponsiveTable rows={data as any[]} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No loans."}
        columns={[
          { key: "emp", header: "Employee", cell: (r) => r.employees?.name ?? "—" },
          { key: "type", header: "Type", cell: (r) => <Badge variant="outline" className="capitalize">{r.loan_type.replace("_"," ")}</Badge> },
          { key: "p", header: "Principal", cell: (r) => `₹${Number(r.principal).toLocaleString("en-IN")}` },
          { key: "emi", header: "EMI", cell: (r) => `₹${Number(r.emi_amount).toLocaleString("en-IN")}` },
          { key: "ten", header: "Tenure", cell: (r) => `${r.tenure_months}m`, hideOnMobile: true },
          { key: "out", header: "Outstanding", cell: (r) => `₹${Number(r.outstanding).toLocaleString("en-IN")}` },
          { key: "status", header: "Status", cell: (r) => <Badge variant="outline" className="capitalize">{r.status}</Badge> },
          { key: "act", header: "", cell: (r) => r.status === "pending" ? <Button size="sm" variant="outline" onClick={() => approve.mutate(r.id)}>Activate</Button> : null },
        ]} />

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>New Loan / Advance</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div><Label>Employee *</Label>
              <Select value={form.employee_id} onValueChange={(v) => setForm({ ...form, employee_id: v })}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>{(employees as any[]).map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Type</Label>
              <Select value={form.loan_type} onValueChange={(v) => setForm({ ...form, loan_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="salary_advance">Salary Advance</SelectItem>
                  <SelectItem value="personal_loan">Personal Loan</SelectItem>
                  <SelectItem value="vehicle_loan">Vehicle Loan</SelectItem>
                  <SelectItem value="emergency">Emergency</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Principal ₹</Label><Input type="number" value={form.principal} onChange={(e) => setForm({ ...form, principal: e.target.value })} /></div>
              <div><Label>Interest % p.a.</Label><Input type="number" value={form.interest_rate} onChange={(e) => setForm({ ...form, interest_rate: e.target.value })} /></div>
              <div><Label>Tenure (months)</Label><Input type="number" value={form.tenure_months} onChange={(e) => setForm({ ...form, tenure_months: e.target.value })} /></div>
              <div><Label>Start month</Label><Input type="date" value={form.start_month} onChange={(e) => setForm({ ...form, start_month: e.target.value })} /></div>
            </div>
            <div className="text-sm text-muted-foreground">
              EMI: ₹{Math.round(calcEmi(Number(form.principal) || 0, Number(form.interest_rate) || 0, Number(form.tenure_months) || 0)).toLocaleString("en-IN")}
            </div>
            <div><Label>Reason</Label><Textarea rows={2} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => create.mutate(form)} disabled={create.isPending}>Record</Button>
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
