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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus, FileText, CheckCircle2, Clock } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/hrms/statutory")({ component: StatutoryPage });

type Form = { return_type: string; period_month: string; total_employees: string; employee_contribution: string; employer_contribution: string; challan_no: string; challan_date: string };
const empty: Form = { return_type: "pf", period_month: new Date().toISOString().slice(0,7) + "-01", total_employees: "", employee_contribution: "", employer_contribution: "", challan_no: "", challan_date: "" };

function StatutoryPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(empty);

  const { data = [], isLoading } = useQuery({
    queryKey: ["statutory"],
    queryFn: async () => (await supabase.from("statutory_returns").select("*").order("period_month", { ascending: false }).limit(500)).data ?? [],
  });

  const create = useMutation({
    mutationFn: async (f: Form) => {
      const total = (Number(f.employee_contribution) || 0) + (Number(f.employer_contribution) || 0);
      const { error } = await supabase.from("statutory_returns").insert({
        return_type: f.return_type, period_month: f.period_month,
        total_employees: Number(f.total_employees) || 0,
        employee_contribution: Number(f.employee_contribution) || 0,
        employer_contribution: Number(f.employer_contribution) || 0,
        total_amount: total, challan_no: f.challan_no || null, challan_date: f.challan_date || null,
        status: "draft",
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Return saved"); setOpen(false); setForm(empty); qc.invalidateQueries({ queryKey: ["statutory"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const file = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("statutory_returns").update({ status: "filed", filed_date: new Date().toISOString().slice(0,10) }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Filed"); qc.invalidateQueries({ queryKey: ["statutory"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const k = (s: string) => (data as any[]).filter((r) => r.status === s).length;

  return (
    <div>
      <PageHeader title="Statutory Returns" subtitle="PF, ESI and Professional Tax filings & challans."
        action={<Button onClick={() => { setForm(empty); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />New return</Button>} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Kpi label="Total" value={data.length} icon={FileText} />
        <Kpi label="Draft" value={k("draft")} icon={Clock} accent />
        <Kpi label="Filed" value={k("filed")} icon={CheckCircle2} />
        <Kpi label="This FY ₹" value={(data as any[]).reduce((s, r) => s + Number(r.total_amount || 0), 0).toLocaleString("en-IN")} icon={FileText} />
      </div>

      <ResponsiveTable rows={data as any[]} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No returns."}
        columns={[
          { key: "type", header: "Type", cell: (r) => <Badge variant="outline" className="uppercase">{r.return_type}</Badge> },
          { key: "period", header: "Period", cell: (r) => r.period_month?.slice(0,7) },
          { key: "emp", header: "Employees", cell: (r) => r.total_employees, hideOnMobile: true },
          { key: "ee", header: "EE", cell: (r) => `₹${Number(r.employee_contribution).toLocaleString("en-IN")}`, hideOnMobile: true },
          { key: "er", header: "ER", cell: (r) => `₹${Number(r.employer_contribution).toLocaleString("en-IN")}`, hideOnMobile: true },
          { key: "total", header: "Total", cell: (r) => `₹${Number(r.total_amount).toLocaleString("en-IN")}` },
          { key: "challan", header: "Challan", cell: (r) => r.challan_no ?? "—", hideOnMobile: true },
          { key: "status", header: "Status", cell: (r) => <Badge variant="outline" className="capitalize">{r.status}</Badge> },
          { key: "act", header: "", cell: (r) => r.status === "draft" ? <Button size="sm" variant="outline" onClick={() => file.mutate(r.id)}>Mark filed</Button> : null },
        ]} />

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>New Statutory Return</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Type</Label>
                <Select value={form.return_type} onValueChange={(v) => setForm({ ...form, return_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pf">PF</SelectItem>
                    <SelectItem value="esi">ESI</SelectItem>
                    <SelectItem value="pt">Professional Tax</SelectItem>
                    <SelectItem value="lwf">Labour Welfare Fund</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Period (month)</Label><Input type="date" value={form.period_month} onChange={(e) => setForm({ ...form, period_month: e.target.value })} /></div>
              <div><Label>Total employees</Label><Input type="number" value={form.total_employees} onChange={(e) => setForm({ ...form, total_employees: e.target.value })} /></div>
              <div><Label>Employee contribution ₹</Label><Input type="number" value={form.employee_contribution} onChange={(e) => setForm({ ...form, employee_contribution: e.target.value })} /></div>
              <div><Label>Employer contribution ₹</Label><Input type="number" value={form.employer_contribution} onChange={(e) => setForm({ ...form, employer_contribution: e.target.value })} /></div>
              <div><Label>Challan #</Label><Input value={form.challan_no} onChange={(e) => setForm({ ...form, challan_no: e.target.value })} /></div>
              <div><Label>Challan date</Label><Input type="date" value={form.challan_date} onChange={(e) => setForm({ ...form, challan_date: e.target.value })} /></div>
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
