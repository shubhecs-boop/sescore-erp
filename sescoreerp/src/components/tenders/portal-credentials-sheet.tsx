import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Eye, EyeOff, Copy, Save, Trash2, Shield, Loader2, RefreshCw, History, KeyRound, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { format, formatDistanceToNow, differenceInDays } from "date-fns";

interface Props {
  portalId: string | null;
  portalName: string;
  onClose: () => void;
}

type AuditRow = { action: string; actor_id: string | null; actor_name: string | null; created_at: string; details: any };

const ROTATION_WARN_DAYS = 90;

export function PortalCredentialsSheet({ portalId, portalName, onClose }: Props) {
  const open = !!portalId;
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [notes, setNotes] = useState("");
  const [reveal, setReveal] = useState(false);
  const [hasExisting, setHasExisting] = useState(false);
  const [lastRotated, setLastRotated] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [showAudit, setShowAudit] = useState(false);

  async function loadAudit(id: string) {
    const { data, error } = await supabase.rpc("list_portal_credential_audit", { _portal_id: id, _limit: 25 });
    if (!error) setAudit((data as AuditRow[]) ?? []);
  }

  useEffect(() => {
    if (!portalId) return;
    setUsername(""); setPassword(""); setNotes("");
    setReveal(false); setHasExisting(false); setLastRotated(null);
    setRotating(false); setShowAudit(false); setAudit([]);
    setLoading(true);
    (async () => {
      const { data, error } = await supabase.rpc("get_portal_credential", { _portal_id: portalId });
      if (error) {
        if (!String(error.message).match(/Forbidden|not exist/i)) toast.error(error.message);
      } else {
        const row = (data as any[])?.[0];
        if (row) {
          setUsername(row.username ?? "");
          setPassword(row.password ?? "");
          setNotes(row.notes ?? "");
          setLastRotated(row.last_rotated_at ?? null);
          setHasExisting(true);
        }
      }
      await loadAudit(portalId);
      setLoading(false);
    })();
  }, [portalId]);

  async function save() {
    if (!portalId) return;
    if (!username.trim() || !password.trim()) { toast.error("Username and password required"); return; }
    setSaving(true);
    const { error } = await supabase.rpc("set_portal_credential", {
      _portal_id: portalId,
      _username: username.trim(),
      _password: password,
      _notes: notes || undefined,
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success(rotating ? "Password rotated (encrypted)" : "Credential saved (encrypted)");
    setHasExisting(true); setLastRotated(new Date().toISOString());
    setRotating(false); setReveal(false);
    loadAudit(portalId);
  }

  function startRotate() {
    setRotating(true);
    setPassword("");
    setReveal(true);
    toast.info("Enter the new password, then click Save to rotate.");
  }

  async function remove() {
    if (!portalId || !confirm("Delete saved credential? This cannot be undone.")) return;
    const { error } = await supabase.rpc("delete_portal_credential", { _portal_id: portalId });
    if (error) { toast.error(error.message); return; }
    toast.success("Credential removed");
    setUsername(""); setPassword(""); setNotes("");
    setHasExisting(false); setLastRotated(null);
    loadAudit(portalId);
  }

  async function copy(value: string, label: string) {
    await navigator.clipboard.writeText(value);
    toast.success(`${label} copied`);
  }

  const rotationAge = lastRotated ? differenceInDays(new Date(), new Date(lastRotated)) : null;
  const rotationStale = rotationAge !== null && rotationAge >= ROTATION_WARN_DAYS;

  function actionLabel(a: string) {
    switch (a) {
      case "CREDENTIAL_REVEAL": return { label: "Revealed", color: "bg-amber-100 text-amber-900" };
      case "CREDENTIAL_WRITE": return { label: "Saved / Rotated", color: "bg-emerald-100 text-emerald-900" };
      case "CREDENTIAL_DELETE": return { label: "Deleted", color: "bg-rose-100 text-rose-900" };
      default: return { label: a, color: "bg-muted" };
    }
  }

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" /> {portalName} — Credentials
          </SheetTitle>
          <SheetDescription>
            Encrypted at rest with pgcrypto. Every reveal, save and delete is recorded in the audit log.
          </SheetDescription>
        </SheetHeader>

        {loading ? (
          <div className="py-12 grid place-items-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : (
          <div className="space-y-4 mt-6">
            {hasExisting && lastRotated && (
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary" className="text-xs">
                  Last rotated {format(new Date(lastRotated), "dd MMM yyyy")} ({formatDistanceToNow(new Date(lastRotated), { addSuffix: true })})
                </Badge>
                {rotationStale && (
                  <Badge variant="destructive" className="text-xs gap-1">
                    <AlertTriangle className="h-3 w-3" /> Rotation overdue
                  </Badge>
                )}
              </div>
            )}

            {rotating && (
              <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 flex items-center gap-2">
                <KeyRound className="h-3.5 w-3.5" /> Rotation in progress — enter the new password and click Save.
              </div>
            )}

            <div className="space-y-1.5">
              <Label>Username / Login ID</Label>
              <div className="flex gap-2">
                <Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="user@org" />
                {username && <Button variant="outline" size="icon" onClick={() => copy(username, "Username")}><Copy className="h-4 w-4" /></Button>}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Password</Label>
              <div className="flex gap-2">
                <Input
                  type={reveal ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="new-password"
                />
                <Button variant="outline" size="icon" onClick={() => setReveal((v) => !v)} title={reveal ? "Hide" : "Reveal"}>
                  {reveal ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
                {password && <Button variant="outline" size="icon" onClick={() => copy(password, "Password")}><Copy className="h-4 w-4" /></Button>}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Notes (MFA / DSC / hint)</Label>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="DSC token PIN, secondary security question, etc." />
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <Button onClick={save} disabled={saving} className="flex-1 min-w-[120px]">
                {saving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />}
                {rotating ? "Save new password" : hasExisting ? "Update" : "Save"}
              </Button>
              {hasExisting && !rotating && (
                <Button variant="outline" onClick={startRotate} title="Rotate password">
                  <RefreshCw className="h-4 w-4 mr-1" /> Rotate
                </Button>
              )}
              {hasExisting && (
                <Button variant="outline" onClick={remove} title="Delete credential"><Trash2 className="h-4 w-4" /></Button>
              )}
            </div>

            <div className="border-t pt-3">
              <button
                type="button"
                className="text-xs font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
                onClick={() => setShowAudit((v) => !v)}
              >
                <History className="h-3.5 w-3.5" />
                {showAudit ? "Hide" : "Show"} audit history ({audit.length})
              </button>
              {showAudit && (
                <div className="mt-2 max-h-64 overflow-y-auto space-y-1.5">
                  {audit.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No activity recorded yet.</p>
                  ) : audit.map((a, i) => {
                    const meta = actionLabel(a.action);
                    return (
                      <div key={i} className="flex items-start justify-between gap-2 text-xs border-b last:border-0 pb-1.5">
                        <div className="min-w-0">
                          <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-medium ${meta.color}`}>{meta.label}</span>
                          <div className="text-muted-foreground mt-0.5 truncate">
                            {a.actor_name ?? "Unknown user"}
                          </div>
                        </div>
                        <div className="text-muted-foreground whitespace-nowrap text-[11px]">
                          {format(new Date(a.created_at), "dd MMM HH:mm")}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <p className="text-xs text-muted-foreground border-t pt-3">
              Only Super Admin, Admin and Tender Manager can view, rotate or delete these. Every action above is logged with your name and timestamp.
            </p>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
