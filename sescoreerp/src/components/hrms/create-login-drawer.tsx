import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle, DrawerDescription } from "@/components/detail-drawer";
import { KeyRound, Copy, RefreshCw, Loader2, CheckCircle2, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { createUserAccount } from "@/lib/admin-users.functions";
import type { AppRole } from "@/hooks/use-auth";

const ROLES: { key: AppRole; label: string }[] = [
  { key: "employee", label: "Employee (self-service only)" },
  { key: "site_engineer", label: "Site Engineer" },
  { key: "project_manager", label: "Project Manager" },
  { key: "store_keeper", label: "Store Keeper" },
  { key: "purchase_manager", label: "Purchase Manager" },
  { key: "accounts", label: "Accounts / Finance" },
  { key: "hr", label: "HR" },
  { key: "tender_manager", label: "Tender Manager" },
  { key: "director", label: "Director" },
  { key: "admin", label: "Admin" },
];

function genPassword() {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ", b = "abcdefghjkmnpqrstuvwxyz", d = "23456789", s = "@#$!";
  const pick = (set: string, n: number) => Array.from({ length: n }, () => set[Math.floor(Math.random() * set.length)]).join("");
  return `${pick(a, 2)}${pick(b, 4)}${pick(d, 3)}${pick(s, 1)}`;
}

export type LoginEmployee = { id: string; employee_code: string; full_name: string; email: string | null; phone: string | null; designation: string | null; department: string | null };

/** Admin-only: create a Supabase login for an employee and link employees.user_id. Shows the credentials once. */
export function CreateLoginDrawer({ employee, open, onOpenChange, onLinked }: {
  employee: LoginEmployee | null; open: boolean; onOpenChange: (o: boolean) => void; onLinked: () => void;
}) {
  const create = useServerFn(createUserAccount);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState(genPassword());
  const [role, setRole] = useState<AppRole>("employee");
  const [show, setShow] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ email: string; password: string } | null>(null);

  useEffect(() => {
    if (!open || !employee) return;
    setEmail(employee.email ?? "");
    setPassword(genPassword());
    setRole(employee.designation?.toLowerCase().includes("site") ? "site_engineer" : employee.designation?.toLowerCase().includes("project manager") ? "project_manager" : "employee");
    setResult(null);
  }, [open, employee]);

  if (!employee) return null;

  async function submit() {
    if (!employee) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast.error("Enter a valid email — it becomes the login ID"); return; }
    if (password.length < 8) { toast.error("Password must be at least 8 characters"); return; }
    setBusy(true);
    try {
      const r = await create({ data: { email: email.trim().toLowerCase(), password, full_name: employee.full_name, role, designation: employee.designation, department: employee.department, employee_code: employee.employee_code, phone: employee.phone } });
      const { error } = await supabase.from("employees").update({ user_id: r.userId, email: email.trim().toLowerCase() }).eq("id", employee.id);
      if (error) toast.warning(`Login created but could not link to employee: ${error.message}`);
      setResult({ email: email.trim().toLowerCase(), password });
      onLinked();
    } catch (e: any) {
      toast.error(e?.message ?? "Could not create login");
    } finally {
      setBusy(false);
    }
  }

  const copy = (t: string) => { navigator.clipboard?.writeText(t); toast.success("Copied"); };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle className="flex items-center gap-2"><KeyRound className="h-4 w-4 text-primary" /> Create login — {employee.full_name}</DrawerTitle>
          <DrawerDescription>{employee.employee_code}{employee.designation ? ` · ${employee.designation}` : ""}. The email becomes the account ID; the password is shown once — share it securely and ask them to change it after first login.</DrawerDescription>
        </DrawerHeader>
        <DrawerBody className="space-y-4">
          {result ? (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/5 p-4 space-y-3">
              <div className="flex items-center gap-2 font-semibold text-emerald-700"><CheckCircle2 className="h-4 w-4" /> Login created & linked</div>
              <Row label="Login ID (email)" value={result.email} onCopy={() => copy(result.email)} />
              <Row label="Temporary password" value={result.password} onCopy={() => copy(result.password)} mono />
              <Button size="sm" variant="outline" onClick={() => copy(`SESCORE ERP login\nURL: ${window.location.origin}/login\nEmail: ${result.email}\nPassword: ${result.password}\nPlease change your password after first login.`)}><Copy className="h-3.5 w-3.5 mr-1" /> Copy welcome message</Button>
              <p className="text-[11px] text-muted-foreground">This password will not be shown again. The employee can reset it any time from the login page ("Forgot password").</p>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <Label>Login email *</Label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" />
              </div>
              <div className="space-y-1.5">
                <Label>Temporary password *</Label>
                <div className="flex gap-2">
                  <Input type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} className="font-mono" />
                  <Button type="button" variant="outline" size="icon" onClick={() => setShow((s) => !s)} aria-label="Toggle">{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                  <Button type="button" variant="outline" size="icon" onClick={() => setPassword(genPassword())} aria-label="Generate"><RefreshCw className="h-4 w-4" /></Button>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Role (what they can access)</Label>
                <Select value={role} onValueChange={(v) => setRole(v as AppRole)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{ROLES.map((r) => <SelectItem key={r.key} value={r.key}>{r.label}</SelectItem>)}</SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">Admins can change roles later from Administration → Users.</p>
              </div>
            </>
          )}
        </DrawerBody>
        <DrawerFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{result ? "Done" : "Cancel"}</Button>
          {!result && <Button onClick={submit} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <KeyRound className="h-4 w-4 mr-1" />} Create login</Button>}
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}

function Row({ label, value, onCopy, mono }: { label: string; value: string; onCopy: () => void; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-md bg-background border px-3 py-2">
      <div className="min-w-0"><div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div><div className={`text-sm font-medium truncate ${mono ? "font-mono" : ""}`}>{value}</div></div>
      <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0" onClick={onCopy} aria-label="Copy"><Copy className="h-4 w-4" /></Button>
    </div>
  );
}
