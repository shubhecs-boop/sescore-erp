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
import { Plus, Wallet, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/hrms/fnf")({ component: FnFPage });

type Form = {
  employee_id: string; separation_date: string; last_working_date: string; reason: string;
  gratuity: string; leave_encashment: string; notice_recovery: string; loan_recovery: string;
  pending_salary: string; bonus: string; other_payable: string; other_recovery: string;
};
const empty: Form = {
  employee_id: "", separation_date: new Date().toISOString().slice(0,10), last_working_date: "", reason: "",
  gratuity: "0", leave_encashment: "0", notice_recovery: "0", loan_recovery: "0",
  pending_salary: "0", bonus: "0", other_payable: "0", other_recovery: "0",
};

function FnFPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(empty);

  const { data = [], isLoading } = useQuery({
    queryKey: ["fnf"],
    queryFn: async () => (await supabase.from("fnf_settlements").select("*,employees(name:full_name)").order("separation_date", { ascending: false }).limit(500)).data ?? [],
  });
  const { data: employees = [] } = useQuery({ queryKey: ["emp-min"], queryFn: async () => (await supabase.from("employees").select("id,name:full_name").order("full_name")).data ?? [] });

  const netPayable = useMemo(() => {
    const pay = Number(form.gratuity) + Number(form.leave_encashment) + Number(form.pending_salary) + Number(form.bonus) + Number(form.other_payable);
    const rec = Number(form.notice_recovery) + Number(form.loan_recovery) + Number(form.other_recovery);
    return pay - rec;
  }, [form]);

  const create = useMutation({
    mutationFn: async (f: Form) => {
      if (!f.employee_id) throw new Error("Employee required");
      const { error } = await supabase.from("fnf_settlements").insert({
        employee_id: f.employee_id, separation_date: f.separation_date, last_working_date: f.last_working_date || null,
        reason: f.reason || null,
        gratuity: Number(f.gratuity), leave_encashment: Number(f.leave_encashment),
        notice_recovery: Number(f.notice_recovery), loan_recovery: Number(f.loan_recovery),
        pending_salary: Number(f.pending_salary), bonus: Number(f.bonus),
        other_payable: Number(f.other_payable), other_recovery: Number(f.other_recovery),
        net_payable: netPayable, status: "draft",
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("F&F created"); setOpen(false); setForm(empty); qc.invalidateQueries({ queryKey: ["fnf"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const pay = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("fnf_settlements").update({ status: "paid", paid_at: new Date().toISOString() }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Marked paid"); qc.invalidateQueries({ queryKey: ["fnf"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const totalPayable = (data as any[]).filter((r) => r.status !== "paid").reduce((s, r) => s + Number(r.net_payable || 0), 0);

  const num = (k: keyof Form, label: string) => (
    <div><Label>{label}</Label><Input type="number" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></div>
  );

  return (
    <div>
      <PageHeader title="Full & Final Settlement" subtitle="Compute gratuity, encashment and recoveries for separating employees."
        action={<Button onClick={() => { setForm(empty); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />New F&F</Button>} />

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-4">
        <Kpi label="Total" value={data.length} icon={CheckCircle2} />
        <Kpi label="Pending payable ₹" value={totalPayable.toLocaleString("en-IN")} icon={Wallet} accent />
        <Kpi label="Paid" value={(data as any[]).filter((r) => r.status === "paid").length} icon={CheckCircle2} />
      </div>

      <ResponsiveTable rows={data as any[]} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No settlements."}
        columns={[
          { key: "emp", header: "Employee", cell: (r) => r.employees?.name ?? "—" },
          { key: "sep", header: "Separation", cell: (r) => r.separation_date },
          { key: "reason", header: "Reason", cell: (r) => r.reason ?? "—", hideOnMobile: true },
          { key: "grat", header: "Gratuity", cell: (r) => `₹${Number(r.gratuity).toLocaleString("en-IN")}`, hideOnMobile: true },
          { key: "enc", header: "Encash.", cell: (r) => `₹${Number(r.leave_encashment).toLocaleString("en-IN")}`, hideOnMobile: true },
          { key: "rec", header: "Recovery", cell: (r) => `₹${(Number(r.notice_recovery) + Number(r.loan_recovery) + Number(r.other_recovery)).toLocaleString("en-IN")}`, hideOnMobile: true },
          { key: "net", header: "Net Payable", cell: (r) => <span className="font-semibold">₹{Number(r.net_payable).toLocaleString("en-IN")}</span> },
          { key: "status", header: "Status", cell: (r) => <Badge variant="outline" className="capitalize">{r.status}</Badge> },
          { key: "act", header: "", cell: (r) => r.status !== "paid" ? <Button size="sm" onClick={() => pay.mutate(r.id)}>Pay</Button> : null },
        ]} />

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>New Full & Final Settlement</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div><Label>Employee *</Label>
              <Select value={form.employee_id} onValueChange={(v) => setForm({ ...form, employee_id: v })}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>{(employees as any[]).map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Separation date</Label><Input type="date" value={form.separation_date} onChange={(e) => setForm({ ...form, separation_date: e.target.value })} /></div>
              <div><Label>Last working day</Label><Input type="date" value={form.last_working_date} onChange={(e) => setForm({ ...form, last_working_date: e.target.value })} /></div>
            </div>
            <div><Label>Reason</Label><Textarea rows={2} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></div>
            <div className="text-sm font-semibold mt-2">Payables</div>
            <div className="grid grid-cols-2 gap-3">
              {num("gratuity", "Gratuity")}
              {num("leave_encashment", "Leave encashment")}
              {num("pending_salary", "Pending salary")}
              {num("bonus", "Bonus")}
              {num("other_payable", "Other payable")}
            </div>
            <div className="text-sm font-semibold mt-2">Recoveries</div>
            <div className="grid grid-cols-2 gap-3">
              {num("notice_recovery", "Notice recovery")}
              {num("loan_recovery", "Loan recovery")}
              {num("other_recovery", "Other recovery")}
            </div>
            <div className="rounded-md bg-primary/5 border border-primary/30 p-3 text-sm flex justify-between">
              <span>Net payable</span><span className="font-bold">₹{netPayable.toLocaleString("en-IN")}</span>
            </div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => create.mutate(form)} disabled={create.isPending}>Save</Button>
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
