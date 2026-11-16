import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle, DrawerDescription } from "@/components/detail-drawer";
import { KeyRound, Copy, RefreshCw, Loader2, CheckCircle2, Users } from "lucide-react";
import { toast } from "sonner";
import { createUserAccount } from "@/lib/admin-users.functions";

function genPassword() {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ", b = "abcdefghjkmnpqrstuvwxyz", d = "23456789", s = "@#$!";
  const pick = (set: string, n: number) => Array.from({ length: n }, () => set[Math.floor(Math.random() * set.length)]).join("");
  return `${pick(a, 2)}${pick(b, 4)}${pick(d, 3)}${pick(s, 1)}`;
}

/** Admin: create a client-portal login (role = client) and link it to the client via client_users. */
export function ClientLoginDrawer({ client, open, onOpenChange }: { client: { id: string; name: string; email?: string | null; contact_person?: string | null; phone?: string | null } | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const create = useServerFn(createUserAccount);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState(genPassword());
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ email: string; password: string } | null>(null);
  const [existing, setExisting] = useState<any[]>([]);

  useEffect(() => {
    if (!open || !client) return;
    setEmail(client.email ?? ""); setName(client.contact_person ?? client.name); setPassword(genPassword()); setResult(null);
    (supabase as any).from("client_users").select("id,user_id,is_active,created_at").eq("client_id", client.id).then(({ data }: any) => setExisting(data ?? []));
  }, [open, client]);

  if (!client) return null;

  async function submit() {
    if (!client) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast.error("Enter a valid email — it becomes the login ID"); return; }
    setBusy(true);
    try {
      const r = await create({ data: { email: email.trim().toLowerCase(), password, full_name: name.trim() || client.name, role: "client", designation: "Client user", department: client.name, phone: client.phone ?? null } });
      const { error } = await (supabase as any).from("client_users").insert({ user_id: r.userId, client_id: client.id, is_active: true });
      if (error) throw new Error(`Login created but not linked to client: ${error.message}`);
      setResult({ email: email.trim().toLowerCase(), password });
      setExisting((xs) => [...xs, { id: r.userId, user_id: r.userId, is_active: true, created_at: new Date().toISOString() }]);
    } catch (e: any) { toast.error(e?.message ?? "Could not create client login"); } finally { setBusy(false); }
  }
  const copy = (t: string) => { navigator.clipboard?.writeText(t); toast.success("Copied"); };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle className="flex items-center gap-2"><KeyRound className="h-4 w-4 text-primary" /> Client portal login — {client.name}</DrawerTitle>
          <DrawerDescription>The client signs in at <span className="font-mono">{typeof window !== "undefined" ? window.location.origin : ""}/login</span> and can raise service tickets with invoice / PO copies. They see only their own tickets.</DrawerDescription>
        </DrawerHeader>
        <DrawerBody className="space-y-4">
          {existing.length > 0 && <div className="text-xs text-muted-foreground inline-flex items-center gap-1.5"><Users className="h-3.5 w-3.5" /> {existing.length} portal login{existing.length > 1 ? "s" : ""} already linked to this client.</div>}
          {result ? (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/5 p-4 space-y-3">
              <div className="flex items-center gap-2 font-semibold text-emerald-700"><CheckCircle2 className="h-4 w-4" /> Client login created</div>
              <Row label="Login ID (email)" value={result.email} onCopy={() => copy(result.email)} />
              <Row label="Temporary password" value={result.password} onCopy={() => copy(result.password)} mono />
              <Button size="sm" variant="outline" onClick={() => copy(`SES Projects — Client Service Portal\nURL: ${window.location.origin}/login\nEmail: ${result.email}\nPassword: ${result.password}\nRaise service tickets, attach invoice / PO copies and track SLA status. Please change your password after first login.`)}><Copy className="h-3.5 w-3.5 mr-1" /> Copy welcome message</Button>
            </div>
          ) : (
            <>
              <div className="space-y-1.5"><Label>Contact name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
              <div className="space-y-1.5"><Label>Login email *</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="contact@client.com" /></div>
              <div className="space-y-1.5"><Label>Temporary password</Label><div className="flex gap-2"><Input value={password} onChange={(e) => setPassword(e.target.value)} className="font-mono" /><Button type="button" variant="outline" size="icon" onClick={() => setPassword(genPassword())}><RefreshCw className="h-4 w-4" /></Button></div></div>
            </>
          )}
        </DrawerBody>
        <DrawerFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{result ? "Done" : "Cancel"}</Button>
          {!result && <Button onClick={submit} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <KeyRound className="h-4 w-4 mr-1" />} Create client login</Button>}
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
function Row({ label, value, onCopy, mono }: { label: string; value: string; onCopy: () => void; mono?: boolean }) {
  return <div className="flex items-center justify-between gap-2 rounded-md bg-background border px-3 py-2"><div className="min-w-0"><div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div><div className={`text-sm font-medium truncate ${mono ? "font-mono" : ""}`}>{value}</div></div><Button size="icon" variant="ghost" className="h-8 w-8 shrink-0" onClick={onCopy}><Copy className="h-4 w-4" /></Button></div>;
}
