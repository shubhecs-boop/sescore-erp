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
import { Plus, Clock, CheckCircle2, XCircle } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/hrms/regularization")({ component: RegularizationPage });

type Form = { employee_id: string; attendance_date: string; request_type: string; in_time: string; out_time: string; reason: string };
const empty: Form = { employee_id: "", attendance_date: new Date().toISOString().slice(0,10), request_type: "missed_punch", in_time: "", out_time: "", reason: "" };

function RegularizationPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(empty);

  const { data = [], isLoading } = useQuery({
    queryKey: ["att-reg"],
    queryFn: async () => (await supabase.from("attendance_regularization").select("*,employees(name:full_name)").order("attendance_date", { ascending: false }).limit(500)).data ?? [],
  });
  const { data: employees = [] } = useQuery({ queryKey: ["emp-min"], queryFn: async () => (await supabase.from("employees").select("id,name:full_name").order("full_name")).data ?? [] });

  const create = useMutation({
    mutationFn: async (f: Form) => {
      if (!f.employee_id) throw new Error("Employee required");
      if (!f.reason) throw new Error("Reason required");
      const { error } = await supabase.from("attendance_regularization").insert({
        employee_id: f.employee_id, attendance_date: f.attendance_date, request_type: f.request_type,
        in_time: f.in_time || null, out_time: f.out_time || null, reason: f.reason, status: "pending",
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Submitted"); setOpen(false); setForm(empty); qc.invalidateQueries({ queryKey: ["att-reg"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const decide = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase.from("attendance_regularization").update({ status, approved_at: new Date().toISOString() }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Updated"); qc.invalidateQueries({ queryKey: ["att-reg"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const k = (s: string) => (data as any[]).filter((r) => r.status === s).length;

  return (
    <div>
      <PageHeader title="Attendance Regularization" subtitle="Missed punches, WFH, and on-duty approvals."
        action={<Button onClick={() => { setForm(empty); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />New request</Button>} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Kpi label="Pending" value={k("pending")} icon={Clock} accent />
        <Kpi label="Approved" value={k("approved")} icon={CheckCircle2} />
        <Kpi label="Rejected" value={k("rejected")} icon={XCircle} />
        <Kpi label="Total" value={data.length} icon={Clock} />
      </div>

      <ResponsiveTable rows={data as any[]} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No requests."}
        columns={[
          { key: "emp", header: "Employee", cell: (r) => r.employees?.name ?? "—" },
          { key: "date", header: "Date", cell: (r) => r.attendance_date },
          { key: "type", header: "Type", cell: (r) => <Badge variant="outline" className="capitalize">{r.request_type.replace("_"," ")}</Badge> },
          { key: "times", header: "In / Out", cell: (r) => `${r.in_time ?? "—"} / ${r.out_time ?? "—"}`, hideOnMobile: true },
          { key: "reason", header: "Reason", cell: (r) => <span className="text-xs">{r.reason}</span>, hideOnMobile: true },
          { key: "status", header: "Status", cell: (r) => <Badge variant="outline" className="capitalize">{r.status}</Badge> },
          { key: "act", header: "", cell: (r) => r.status === "pending" ? (
            <div className="flex gap-1">
              <Button size="sm" variant="outline" onClick={() => decide.mutate({ id: r.id, status: "approved" })}>Approve</Button>
              <Button size="sm" variant="ghost" onClick={() => decide.mutate({ id: r.id, status: "rejected" })}>Reject</Button>
            </div>
          ) : null },
        ]} />

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>New Regularization</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div><Label>Employee *</Label>
              <Select value={form.employee_id} onValueChange={(v) => setForm({ ...form, employee_id: v })}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>{(employees as any[]).map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Date</Label><Input type="date" value={form.attendance_date} onChange={(e) => setForm({ ...form, attendance_date: e.target.value })} /></div>
              <div><Label>Type</Label>
                <Select value={form.request_type} onValueChange={(v) => setForm({ ...form, request_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="missed_punch">Missed Punch</SelectItem>
                    <SelectItem value="wfh">Work From Home</SelectItem>
                    <SelectItem value="on_duty">On Duty</SelectItem>
                    <SelectItem value="late_in">Late In</SelectItem>
                    <SelectItem value="early_out">Early Out</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div><Label>In Time</Label><Input type="time" value={form.in_time} onChange={(e) => setForm({ ...form, in_time: e.target.value })} /></div>
              <div><Label>Out Time</Label><Input type="time" value={form.out_time} onChange={(e) => setForm({ ...form, out_time: e.target.value })} /></div>
            </div>
            <div><Label>Reason *</Label><Textarea rows={2} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => create.mutate(form)} disabled={create.isPending}>Submit</Button>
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
