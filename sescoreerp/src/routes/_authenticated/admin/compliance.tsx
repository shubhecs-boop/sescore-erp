import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger,
} from "@/components/ui/dialog";
import { Loader2, Plus, CheckCircle2, AlertTriangle, Calendar as CalendarIcon } from "lucide-react";
import { toast } from "sonner";
import { format, isBefore, parseISO, startOfDay } from "date-fns";

export const Route = createFileRoute("/_authenticated/admin/compliance")({
  component: CompliancePage,
});

type Event = {
  id: string;
  company_id: string | null;
  category: string;
  title: string;
  description: string | null;
  due_date: string;
  period: string | null;
  status: string;
  assigned_to: string | null;
  reference_no: string | null;
  filed_at: string | null;
  amount: number | null;
  recurrence: string | null;
};

const CATEGORIES = ["GST", "TDS", "PF", "ESI", "PT", "ROC", "OTHER"];
const STATUSES = ["pending", "in_progress", "filed", "overdue", "waived"];

function statusVariant(s: string): "default" | "secondary" | "destructive" | "outline" {
  if (s === "filed") return "default";
  if (s === "overdue") return "destructive";
  if (s === "in_progress") return "secondary";
  return "outline";
}

function CompliancePage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<string>("all");
  const [open, setOpen] = useState(false);

  const events = useQuery({
    queryKey: ["compliance_events", filter],
    queryFn: async () => {
      let q = supabase
        .from("compliance_events" as never)
        .select("*")
        .order("due_date", { ascending: true })
        .limit(500);
      if (filter !== "all") q = q.eq("status", filter);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as Event[];
    },
  });

  const markFiled = useMutation({
    mutationFn: async ({ id, reference_no }: { id: string; reference_no: string }) => {
      const { error } = await (supabase as any)
        .from("compliance_events")
        .update({
          status: "filed",
          reference_no,
          filed_at: new Date().toISOString(),
        })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["compliance_events"] });
      toast.success("Marked as filed");
    },
    onError: (e: any) => toast.error(e.message),
  });

  const today = startOfDay(new Date());
  const upcoming = (events.data ?? []).filter(
    (e) => e.status !== "filed" && e.status !== "waived",
  );
  const overdueCount = upcoming.filter((e) => isBefore(parseISO(e.due_date), today)).length;
  const next7 = upcoming.filter((e) => {
    const d = parseISO(e.due_date);
    const diff = (d.getTime() - today.getTime()) / 86400000;
    return diff >= 0 && diff <= 7;
  }).length;

  return (
    <div className="container mx-auto p-4 md:p-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <CalendarIcon className="h-6 w-6" /> Compliance Calendar
          </h1>
          <p className="text-sm text-muted-foreground">
            Statutory due dates — GST, TDS, PF, ESI, PT, ROC — tracked per company.
          </p>
        </div>
        <NewEventDialog open={open} setOpen={setOpen} onCreated={() => events.refetch()} />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Overdue</div>
            <div className="text-2xl font-bold text-destructive flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" /> {overdueCount}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Due in 7 days</div>
            <div className="text-2xl font-bold">{next7}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Open total</div>
            <div className="text-2xl font-bold">{upcoming.length}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Events</CardTitle>
          <Select value={filter} onValueChange={setFilter}>
            <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent className="p-0">
          {events.isLoading ? (
            <div className="p-8 text-center"><Loader2 className="h-5 w-5 animate-spin inline" /></div>
          ) : (events.data?.length ?? 0) === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              No events. Click "Add event" to seed your statutory calendar.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs uppercase">
                  <tr>
                    <th className="text-left p-2">Due</th>
                    <th className="text-left p-2">Category</th>
                    <th className="text-left p-2">Title</th>
                    <th className="text-left p-2">Period</th>
                    <th className="text-right p-2">Amount</th>
                    <th className="text-left p-2">Status</th>
                    <th className="text-left p-2">Reference</th>
                    <th className="text-right p-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {(events.data ?? []).map((e) => {
                    const overdue =
                      e.status !== "filed" &&
                      e.status !== "waived" &&
                      isBefore(parseISO(e.due_date), today);
                    return (
                      <tr key={e.id} className="border-t hover:bg-muted/30">
                        <td className="p-2 whitespace-nowrap">
                          <span className={overdue ? "text-destructive font-medium" : ""}>
                            {format(parseISO(e.due_date), "dd MMM yyyy")}
                          </span>
                        </td>
                        <td className="p-2"><Badge variant="outline">{e.category}</Badge></td>
                        <td className="p-2 font-medium">{e.title}</td>
                        <td className="p-2 text-xs">{e.period ?? "—"}</td>
                        <td className="p-2 text-right tabular-nums">
                          {e.amount != null ? `₹ ${Number(e.amount).toLocaleString("en-IN")}` : "—"}
                        </td>
                        <td className="p-2">
                          <Badge variant={statusVariant(overdue ? "overdue" : e.status)}>
                            {overdue ? "overdue" : e.status}
                          </Badge>
                        </td>
                        <td className="p-2 text-xs font-mono">{e.reference_no ?? "—"}</td>
                        <td className="p-2 text-right">
                          {e.status !== "filed" && e.status !== "waived" && (
                            <FileButton
                              onConfirm={(ref) => markFiled.mutate({ id: e.id, reference_no: ref })}
                              loading={markFiled.isPending}
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function FileButton({ onConfirm, loading }: { onConfirm: (ref: string) => void; loading: boolean }) {
  const [open, setOpen] = useState(false);
  const [ref, setRef] = useState("");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <CheckCircle2 className="h-3 w-3 mr-1" /> Mark filed
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Mark as filed</DialogTitle></DialogHeader>
        <div className="space-y-2">
          <Label>ARN / Challan / Reference no.</Label>
          <Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="e.g. AA12345..." />
        </div>
        <DialogFooter>
          <Button onClick={() => { onConfirm(ref); setOpen(false); setRef(""); }} disabled={!ref || loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NewEventDialog({
  open, setOpen, onCreated,
}: { open: boolean; setOpen: (b: boolean) => void; onCreated: () => void }) {
  const [form, setForm] = useState({
    category: "GST",
    title: "",
    description: "",
    due_date: format(new Date(), "yyyy-MM-dd"),
    period: "",
    amount: "",
    recurrence: "monthly",
  });
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!form.title || !form.due_date) {
      toast.error("Title and due date required"); return;
    }
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { data: prof } = await supabase
      .from("profiles").select("company_id").eq("id", user!.id).maybeSingle();
    const { error } = await (supabase as any).from("compliance_events").insert({
      category: form.category,
      title: form.title,
      description: form.description || null,
      due_date: form.due_date,
      period: form.period || null,
      amount: form.amount ? Number(form.amount) : null,
      recurrence: form.recurrence,
      company_id: prof?.company_id ?? null,
      created_by: user!.id,
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Event added");
    setOpen(false);
    setForm({ ...form, title: "", description: "", period: "", amount: "" });
    onCreated();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button><Plus className="h-4 w-4 mr-1" /> Add event</Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>New compliance event</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Category</Label>
              <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Recurrence</Label>
              <Select value={form.recurrence} onValueChange={(v) => setForm({ ...form, recurrence: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="monthly">Monthly</SelectItem>
                  <SelectItem value="quarterly">Quarterly</SelectItem>
                  <SelectItem value="yearly">Yearly</SelectItem>
                  <SelectItem value="one_off">One-off</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>Title</Label>
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. GSTR-3B for May-2026" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Due date</Label>
              <Input type="date" value={form.due_date}
                onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
            </div>
            <div>
              <Label>Period</Label>
              <Input value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })}
                placeholder="May-2026" />
            </div>
          </div>
          <div>
            <Label>Amount (optional)</Label>
            <Input type="number" value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="0.00" />
          </div>
          <div>
            <Label>Notes</Label>
            <Textarea value={form.description} rows={2}
              onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={save} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
