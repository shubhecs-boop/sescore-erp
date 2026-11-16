import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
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
import { Plus, Ticket, Clock, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/hrms/helpdesk")({ component: HelpdeskPage });

type Form = { category: string; subject: string; description: string; priority: string };
const empty: Form = { category: "payroll", subject: "", description: "", priority: "normal" };

function HelpdeskPage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(empty);

  const { data = [], isLoading } = useQuery({
    queryKey: ["hr-tickets"],
    queryFn: async () => (await supabase.from("hr_tickets").select("*").order("created_at", { ascending: false }).limit(500)).data ?? [],
  });

  const create = useMutation({
    mutationFn: async (f: Form) => {
      if (!f.subject.trim()) throw new Error("Subject required");
      if (!user?.id) throw new Error("Login required");
      const ticket_no = `HR-${Date.now().toString().slice(-8)}`;
      const { error } = await supabase.from("hr_tickets").insert({
        ticket_no, raised_by: user.id, category: f.category, subject: f.subject.trim(),
        description: f.description || null, priority: f.priority, status: "open",
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Ticket raised"); setOpen(false); setForm(empty); qc.invalidateQueries({ queryKey: ["hr-tickets"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const patch: any = { status };
      if (status === "resolved") patch.resolved_at = new Date().toISOString();
      const { error } = await supabase.from("hr_tickets").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Updated"); qc.invalidateQueries({ queryKey: ["hr-tickets"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const k = (s: string) => (data as any[]).filter((r) => r.status === s).length;

  return (
    <div>
      <PageHeader title="HR Helpdesk" subtitle="Raise and track HR queries (payroll, attendance, benefits)."
        action={<Button onClick={() => { setForm(empty); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />Raise ticket</Button>} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Kpi label="Total" value={data.length} icon={Ticket} />
        <Kpi label="Open" value={k("open")} icon={Clock} accent />
        <Kpi label="In progress" value={k("in_progress")} icon={Clock} />
        <Kpi label="Resolved" value={k("resolved")} icon={CheckCircle2} />
      </div>

      <ResponsiveTable rows={data as any[]} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No tickets."}
        columns={[
          { key: "no", header: "Ticket #", cell: (r) => <span className="font-mono text-xs">{r.ticket_no}</span> },
          { key: "subj", header: "Subject", cell: (r) => <div><div className="font-medium">{r.subject}</div><div className="text-xs text-muted-foreground capitalize">{r.category}</div></div> },
          { key: "pri", header: "Priority", cell: (r) => <Badge variant="outline" className="capitalize">{r.priority}</Badge>, hideOnMobile: true },
          { key: "status", header: "Status", cell: (r) => <Badge variant="outline" className="capitalize">{r.status.replace("_"," ")}</Badge> },
          { key: "act", header: "", cell: (r) => (
            <div className="flex gap-1">
              {r.status === "open" && <Button size="sm" variant="outline" onClick={() => setStatus.mutate({ id: r.id, status: "in_progress" })}>Start</Button>}
              {r.status !== "resolved" && r.status !== "closed" && <Button size="sm" onClick={() => setStatus.mutate({ id: r.id, status: "resolved" })}>Resolve</Button>}
            </div>
          )},
        ]} />

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>Raise HR Ticket</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Category</Label>
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="payroll">Payroll</SelectItem>
                    <SelectItem value="attendance">Attendance</SelectItem>
                    <SelectItem value="leave">Leave</SelectItem>
                    <SelectItem value="benefits">Benefits</SelectItem>
                    <SelectItem value="documents">Documents</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Priority</Label>
                <Select value={form.priority} onValueChange={(v) => setForm({ ...form, priority: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="normal">Normal</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="urgent">Urgent</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div><Label>Subject *</Label><Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></div>
            <div><Label>Description</Label><Textarea rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => create.mutate(form)} disabled={create.isPending}>Raise</Button>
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
