import { createFileRoute } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { ListPageShell } from "@/components/module-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger, DrawerFooter } from "@/components/detail-drawer";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Plus, Loader2, Search, KeyRound, ShieldCheck, MailCheck } from "lucide-react";
import { CreateLoginDrawer } from "@/components/hrms/create-login-drawer";

export const Route = createFileRoute("/_authenticated/hrms/employees")({ component: withRoleGate("/hrms/employees", EmployeesPage) });

interface Emp { id: string; employee_code: string; full_name: string; email: string | null; phone: string | null; designation: string | null; department: string | null; employment_status: string; ctc_annual: number | null; user_id: string | null; }

function EmployeesPage() {
  const { isAdmin, hasRole } = useAuth();
  const canEdit = isAdmin || hasRole("hr");
  const [rows, setRows] = useState<Emp[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [loginFor, setLoginFor] = useState<Emp | null>(null);

  async function sendReset(e: Emp) {
    if (!e.email) { toast.error("No email on file"); return; }
    const { error } = await supabase.auth.resetPasswordForEmail(e.email, { redirectTo: `${window.location.origin}/reset-password` });
    if (error) toast.error(error.message); else toast.success(`Password reset link sent to ${e.email}`);
  }
  const [q, setQ] = useState("");
  const [form, setForm] = useState({ employee_code: "", full_name: "", email: "", phone: "", designation: "", department: "", ctc_annual: "" });
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("employees").select("*").order("created_at", { ascending: false });
    if (error) toast.error(error.message); else setRows((data ?? []) as Emp[]);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const onCreate = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    const { error } = await supabase.from("employees").insert({
      employee_code: form.employee_code, full_name: form.full_name, email: form.email || null,
      phone: form.phone || null, designation: form.designation || null, department: form.department || null,
      ctc_annual: form.ctc_annual ? Number(form.ctc_annual) : 0,
    });
    setBusy(false);
    if (error) toast.error(error.message);
    else { toast.success("Employee added"); setOpen(false); setForm({ employee_code: "", full_name: "", email: "", phone: "", designation: "", department: "", ctc_annual: "" }); load(); }
  };

  const filtered = rows.filter((r) => !q || r.full_name.toLowerCase().includes(q.toLowerCase()) || r.employee_code.toLowerCase().includes(q.toLowerCase()));

  return (
    <ListPageShell title="Employees" subtitle={`${rows.length} on the rolls`} action={
      canEdit && (
        <Drawer open={open} onOpenChange={setOpen}>
          <DrawerTrigger asChild><Button><Plus className="h-4 w-4 mr-1" /> Add employee</Button></DrawerTrigger>
          <DrawerContent>
            <DrawerHeader><DrawerTitle>New employee</DrawerTitle></DrawerHeader>
            <form onSubmit={onCreate} className="grid grid-cols-2 gap-3">
              <div className="col-span-1"><Label>Employee code *</Label><Input required value={form.employee_code} onChange={(e) => setForm({ ...form, employee_code: e.target.value })} /></div>
              <div className="col-span-1"><Label>Full name *</Label><Input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></div>
              <div className="col-span-1"><Label>Email</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
              <div className="col-span-1"><Label>Phone</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
              <div className="col-span-1"><Label>Designation</Label><Input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} /></div>
              <div className="col-span-1"><Label>Department</Label><Input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} /></div>
              <div className="col-span-2"><Label>Annual CTC (₹)</Label><Input type="number" value={form.ctc_annual} onChange={(e) => setForm({ ...form, ctc_annual: e.target.value })} /></div>
              <DrawerFooter className="col-span-2"><Button type="submit" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}</Button></DrawerFooter>
            </form>
          </DrawerContent>
        </Drawer>
      )
    }>
      <div className="relative mb-4 max-w-sm">
        <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Search by name or code…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {loading ? <div className="grid place-items-center h-40"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div> : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.length === 0 && <Card><CardContent className="p-6 text-sm text-muted-foreground text-center">No employees yet. {canEdit && "Click \"Add employee\" to begin."}</CardContent></Card>}
          {filtered.map((e) => (
            <Card key={e.id}>
              <CardContent className="p-4 flex items-start gap-3">
                <Avatar><AvatarFallback>{e.full_name.split(" ").map((s) => s[0]).slice(0, 2).join("")}</AvatarFallback></Avatar>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold truncate">{e.full_name}</p>
                    <Badge variant="secondary" className="text-[10px] capitalize">{e.employment_status}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{e.employee_code} · {e.designation || "—"}</p>
                  <p className="text-xs text-muted-foreground mt-1">{e.department || ""}</p>
                  {canEdit && e.ctc_annual ? <p className="text-xs mt-2 font-medium">CTC ₹{Number(e.ctc_annual).toLocaleString("en-IN")}/yr</p> : null}
                  {canEdit && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {e.user_id ? (
                        <>
                          <Badge variant="outline" className="text-[10px] border-emerald-500/40 text-emerald-700"><ShieldCheck className="h-3 w-3 mr-1" /> Login active</Badge>
                          <Button size="sm" variant="ghost" className="h-6 px-2 text-[11px]" onClick={() => sendReset(e)} title="Email a password reset link"><MailCheck className="h-3 w-3 mr-1" /> Reset password</Button>
                        </>
                      ) : isAdmin ? (
                        <Button size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={() => setLoginFor(e)}><KeyRound className="h-3 w-3 mr-1" /> Create login</Button>
                      ) : (
                        <Badge variant="outline" className="text-[10px] text-muted-foreground">No login yet — ask an admin</Badge>
                      )}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      <CreateLoginDrawer employee={loginFor} open={!!loginFor} onOpenChange={(o) => !o && setLoginFor(null)} onLinked={load} />
    </ListPageShell>
  );
}
