import { createFileRoute, Link } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, type AppRole } from "@/hooks/use-auth";
import { useServerFn } from "@tanstack/react-start";
import { createUserAccount, deleteUserAccount, sendPasswordResetForUser } from "@/lib/admin-users.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { PasswordInput } from "@/components/password-input";
import {
  Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger, DrawerFooter, DrawerDescription,
} from "@/components/detail-drawer";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { Search, ShieldCheck, Trash2, UserPlus, KeyRound, Loader2, Lock } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/users")({
  component: withRoleGate("/admin/users", UsersAdminPage),
});

const ALL_ROLES: AppRole[] = [
  "super_admin", "admin", "director", "tender_manager",
  "project_manager", "purchase_manager", "accounts", "hr",
  "store_keeper", "site_engineer", "employee", "vendor",
];

interface Row {
  id: string;
  email: string | null;
  full_name: string | null;
  designation: string | null;
  department: string | null;
  roles: AppRole[];
}

function generatePassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  let p = "";
  for (let i = 0; i < 12; i++) p += chars[Math.floor(Math.random() * chars.length)];
  return p + "!";
}

function UsersAdminPage() {
  const { isAdmin, user, loading: authLoading } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [addOpen, setAddOpen] = useState(false);

  const createFn = useServerFn(createUserAccount);
  const deleteFn = useServerFn(deleteUserAccount);
  const resetFn = useServerFn(sendPasswordResetForUser);

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: profs, error: pe }, { data: rs, error: re }] = await Promise.all([
      supabase.from("profiles").select("id,email,full_name,designation,department"),
      supabase.from("user_roles").select("user_id,role"),
    ]);
    if (pe || re) {
      toast.error(pe?.message || re?.message || "Failed to load users");
      setLoading(false);
      return;
    }
    const map = new Map<string, AppRole[]>();
    (rs ?? []).forEach((r) => {
      const arr = map.get(r.user_id) ?? [];
      arr.push(r.role as AppRole);
      map.set(r.user_id, arr);
    });
    setRows(
      (profs ?? []).map((p) => ({
        id: p.id,
        email: p.email,
        full_name: p.full_name,
        designation: p.designation,
        department: p.department,
        roles: map.get(p.id) ?? [],
      })),
    );
    setLoading(false);
  }, []);

  useEffect(() => { if (isAdmin) load(); }, [isAdmin, load]);

  if (authLoading) return <div className="p-6">Loading…</div>;
  if (!isAdmin) {
    return (
      <div className="p-6">
        <h1 className="text-2xl font-semibold mb-2">Restricted</h1>
        <p className="text-muted-foreground">Only Super Admin / Admin can manage users & roles.</p>
      </div>
    );
  }

  const addRole = async (uid: string, role: AppRole) => {
    const { error } = await supabase.from("user_roles").insert({ user_id: uid, role });
    if (error) return toast.error(error.message);
    toast.success(`Granted ${role}`);
    load();
  };
  const removeRole = async (uid: string, role: AppRole) => {
    if (uid === user?.id && role === "super_admin") {
      return toast.error("You cannot remove your own Super Admin role");
    }
    const { error } = await supabase.from("user_roles").delete().eq("user_id", uid).eq("role", role);
    if (error) return toast.error(error.message);
    toast.success(`Revoked ${role}`);
    load();
  };

  const handleDelete = async (uid: string) => {
    try { await deleteFn({ data: { userId: uid } }); toast.success("User deleted"); load(); }
    catch (e: any) { toast.error(e.message); }
  };

  const handleReset = async (email: string) => {
    try {
      await resetFn({ data: { email, redirectTo: `${window.location.origin}/reset-password` } });
      toast.success(`Reset link generated for ${email}`);
    } catch (e: any) { toast.error(e.message); }
  };

  const filtered = rows.filter((r) => {
    const s = q.toLowerCase();
    return !s
      || (r.full_name ?? "").toLowerCase().includes(s)
      || (r.email ?? "").toLowerCase().includes(s)
      || (r.department ?? "").toLowerCase().includes(s);
  });

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex items-start md:items-center justify-between flex-col md:flex-row gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Users & Roles</h1>
          <p className="text-sm text-muted-foreground">Create staff accounts and assign roles. Public sign-up is disabled — only admins can add users.</p>
        </div>
        <div className="flex gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email…" className="pl-9" />
          </div>
          <AddUserDialog open={addOpen} onOpenChange={setAddOpen} onCreated={load} createFn={createFn} />
        </div>
      </div>

      <div className="rounded-lg border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Department</th>
                <th className="px-4 py-3 font-medium">Roles</th>
                <th className="px-4 py-3 font-medium w-56">Grant role</th>
                <th className="px-4 py-3 font-medium w-32">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">Loading…</td></tr>
              )}
              {!loading && filtered.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">No users found.</td></tr>
              )}
              {filtered.map((r) => (
                <tr key={r.id} className="border-t">
                  <td className="px-4 py-3">
                    <div className="font-medium">{r.full_name || "—"}</div>
                    {r.designation && <div className="text-xs text-muted-foreground">{r.designation}</div>}
                  </td>
                  <td className="px-4 py-3">{r.email}</td>
                  <td className="px-4 py-3">{r.department || "—"}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {r.roles.length === 0 && <span className="text-xs text-muted-foreground">No roles</span>}
                      {r.roles.map((role) => (
                        <Badge key={role} variant="secondary" className="gap-1">
                          {role === "super_admin" && <ShieldCheck className="h-3 w-3" />}
                          {role}
                          <button
                            onClick={() => removeRole(r.id, role)}
                            className="ml-1 hover:text-destructive"
                            title="Revoke role"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </Badge>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      className="w-full rounded-md border bg-background px-2 py-1.5 text-sm"
                      value=""
                      onChange={(e) => {
                        if (e.target.value) addRole(r.id, e.target.value as AppRole);
                        e.target.value = "";
                      }}
                    >
                      <option value="">+ Add role…</option>
                      {ALL_ROLES.filter((x) => !r.roles.includes(x)).map((x) => (
                        <option key={x} value={x}>{x}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1">
                      <Button asChild size="icon" variant="ghost" title="Page access">
                        <Link to="/admin/user-access/$userId" params={{ userId: r.id }}>
                          <Lock className="h-4 w-4" />
                        </Link>
                      </Button>
                      {r.email && (
                        <Button size="icon" variant="ghost" title="Send password reset" onClick={() => handleReset(r.email!)}>
                          <KeyRound className="h-4 w-4" />
                        </Button>
                      )}
                      {r.id !== user?.id && (
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button size="icon" variant="ghost" className="text-destructive hover:text-destructive" title="Delete user">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete this user?</AlertDialogTitle>
                              <AlertDialogDescription>
                                This permanently removes <strong>{r.full_name || r.email}</strong> and all linked role assignments. This cannot be undone.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => handleDelete(r.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function AddUserDialog({
  open, onOpenChange, onCreated, createFn,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCreated: () => void;
  createFn: ReturnType<typeof useServerFn<typeof createUserAccount>>;
}) {
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    email: "", full_name: "", role: "employee" as AppRole,
    designation: "", department: "", employee_code: "", phone: "",
    password: generatePassword(),
  });

  const reset = () => setForm({
    email: "", full_name: "", role: "employee",
    designation: "", department: "", employee_code: "", phone: "",
    password: generatePassword(),
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await createFn({ data: {
        email: form.email.trim().toLowerCase(),
        password: form.password,
        full_name: form.full_name.trim(),
        role: form.role,
        designation: form.designation || null,
        department: form.department || null,
        employee_code: form.employee_code || null,
        phone: form.phone || null,
      } });
      toast.success(`Account created — temporary password: ${form.password}`, { duration: 15000 });
      reset();
      onOpenChange(false);
      onCreated();
    } catch (e: any) {
      toast.error(e.message);
    } finally { setBusy(false); }
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerTrigger asChild>
        <Button><UserPlus className="h-4 w-4 mr-1" /> Add user</Button>
      </DrawerTrigger>
      <DrawerContent size="lg">
        <DrawerHeader>
          <DrawerTitle>Create staff account</DrawerTitle>
          <DrawerDescription>The user can sign in immediately. Share the temporary password securely — they should change it from their profile.</DrawerDescription>
        </DrawerHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Full name</Label>
              <Input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Email</Label>
              <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Role</Label>
              <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v as AppRole })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ALL_ROLES.map((r) => <SelectItem key={r} value={r}>{r.replace("_", " ")}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Employee code</Label>
              <Input value={form.employee_code} onChange={(e) => setForm({ ...form, employee_code: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Designation</Label>
              <Input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Department</Label>
              <Input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Phone</Label>
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Temporary password</Label>
              <div className="flex gap-2">
                <PasswordInput required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
                <Button type="button" variant="secondary" onClick={() => setForm({ ...form, password: generatePassword() })}>Regenerate</Button>
              </div>
              <p className="text-xs text-muted-foreground">Copy this — it'll be shown once after creation. The user can reset their password from the login page.</p>
            </div>
          </div>
          <DrawerFooter>
            <Button type="submit" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create account"}</Button>
          </DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
