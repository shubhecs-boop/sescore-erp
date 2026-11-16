import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Loader2, Plus, Check, X, FileText } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

interface Props { tenderId: string }

type Invite = {
  id: string; vendor_id: string | null; invited_email: string | null; status: string;
  due_at: string | null; scope_note: string | null; responded_at: string | null;
  vendors?: { name: string } | null;
};
type Proposal = {
  id: string; vendor_id: string | null; price: number | null; currency: string | null;
  validity_days: number | null; delivery_weeks: number | null; technical_notes: string | null;
  commercial_notes: string | null; status: string; submitted_at: string | null;
  score: number | null; decision_notes: string | null;
  vendors?: { name: string } | null;
};

const money = (n: number | null, c?: string | null) =>
  n === null ? "—" : new Intl.NumberFormat("en-IN", { style: "currency", currency: c || "INR", maximumFractionDigits: 0 }).format(n);

export function BidPortalTab({ tenderId }: Props) {
  const [invites, setInvites] = useState<Invite[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [vendors, setVendors] = useState<{ id: string; name: string; email: string | null }[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [vendorId, setVendorId] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    const [{ data: inv }, { data: prop }, { data: v }] = await Promise.all([
      supabase.from("tender_bid_invites").select("*, vendors(name)").eq("tender_id", tenderId).order("created_at"),
      supabase.from("tender_bid_proposals").select("*, vendors(name)").eq("tender_id", tenderId).order("price", { nullsFirst: false }),
      supabase.from("vendors").select("id,name,email").eq("approved", true).order("name").limit(500),
    ]);
    setInvites((inv ?? []) as Invite[]);
    setProposals((prop ?? []) as Proposal[]);
    setVendors((v ?? []) as any);
    setLoading(false);
  }
  useEffect(() => { load(); }, [tenderId]);

  async function invite() {
    if (!vendorId) return toast.error("Pick a vendor");
    setSaving(true);
    try {
      const vendor = vendors.find((x) => x.id === vendorId);
      const { data: userRes } = await supabase.auth.getUser();
      const uid = userRes.user?.id ?? null;
      const { data: prof } = uid ? await supabase.from("profiles").select("company_id").eq("id", uid).maybeSingle() : { data: null };
      const { error } = await supabase.from("tender_bid_invites").insert({
        tender_id: tenderId,
        vendor_id: vendorId,
        invited_email: vendor?.email ?? null,
        due_at: dueAt ? new Date(dueAt).toISOString() : null,
        scope_note: note || null,
        status: "invited",
        created_by: uid,
        company_id: prof?.company_id ?? null,
      });
      if (error) throw error;
      toast.success("Vendor invited to bid");
      setOpen(false); setVendorId(""); setDueAt(""); setNote("");
      load();
    } catch (e: any) {
      toast.error(e.message);
    } finally { setSaving(false); }
  }

  async function decide(p: Proposal, status: "accepted" | "rejected") {
    const notes = window.prompt(status === "accepted" ? "Award note (optional)" : "Reason (optional)") ?? null;
    const { data: userRes } = await supabase.auth.getUser();
    const { error } = await supabase.from("tender_bid_proposals").update({
      status, decided_at: new Date().toISOString(), decided_by: userRes.user?.id ?? null, decision_notes: notes,
    }).eq("id", p.id);
    if (error) return toast.error(error.message);
    toast.success(status === "accepted" ? "Proposal accepted" : "Proposal rejected");
    load();
  }

  if (loading) return <Card className="p-6"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></Card>;

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-medium">Invited vendors ({invites.length})</h3>
            <p className="text-sm text-muted-foreground">Invited vendors see this tender in their own portal and submit their proposal there.</p>
          </div>
          <Button size="sm" onClick={() => setOpen(true)}><Plus className="h-4 w-4 mr-1" />Invite vendor</Button>
        </div>
        {invites.length === 0 ? (
          <p className="text-sm text-muted-foreground">No vendors invited yet.</p>
        ) : (
          <div className="space-y-1">
            {invites.map((i) => (
              <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm">
                <div className="min-w-0">
                  <div className="font-medium truncate">{i.vendors?.name ?? i.invited_email ?? "Vendor"}</div>
                  {i.scope_note && <div className="text-xs text-muted-foreground line-clamp-1">{i.scope_note}</div>}
                </div>
                <div className="flex items-center gap-2">
                  {i.due_at && <span className="text-xs text-muted-foreground">Due {format(new Date(i.due_at), "dd MMM yyyy")}</span>}
                  <Badge variant="outline">{i.status}</Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-4 space-y-3">
        <h3 className="font-medium">Proposals received ({proposals.filter((p) => p.status !== "draft").length})</h3>
        {proposals.length === 0 ? (
          <p className="text-sm text-muted-foreground">No proposals yet.</p>
        ) : (
          <div className="space-y-2">
            {proposals.map((p) => (
              <div key={p.id} className="rounded-md border p-3 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-medium">{p.vendors?.name ?? "Vendor"}</div>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums">{money(p.price, p.currency)}</span>
                    <Badge variant={p.status === "accepted" ? "default" : "outline"}>{p.status}</Badge>
                  </div>
                </div>
                <div className="text-xs text-muted-foreground">
                  {p.validity_days ? `Valid ${p.validity_days} days · ` : ""}
                  {p.delivery_weeks ? `Completion ${p.delivery_weeks} weeks · ` : ""}
                  {p.submitted_at ? `Submitted ${format(new Date(p.submitted_at), "dd MMM yyyy")}` : "Not submitted yet"}
                </div>
                {p.technical_notes && <p className="text-sm">{p.technical_notes}</p>}
                {p.commercial_notes && <p className="text-sm text-muted-foreground">{p.commercial_notes}</p>}
                <ProposalDocs proposalId={p.id} />
                {p.status === "submitted" && (
                  <div className="flex gap-2 pt-1">
                    <Button size="sm" onClick={() => decide(p, "accepted")}><Check className="h-4 w-4 mr-1" />Accept</Button>
                    <Button size="sm" variant="outline" className="text-destructive" onClick={() => decide(p, "rejected")}>
                      <X className="h-4 w-4 mr-1" />Reject
                    </Button>
                  </div>
                )}
                {p.decision_notes && <p className="text-xs text-muted-foreground">Decision note: {p.decision_notes}</p>}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Invite a vendor to bid</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <label className="block"><div className="text-xs font-medium mb-1">Vendor *</div>
              <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={vendorId} onChange={(e) => setVendorId(e.target.value)}>
                <option value="">— Select vendor —</option>
                {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </select>
            </label>
            <label className="block"><div className="text-xs font-medium mb-1">Response due</div>
              <Input type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
            </label>
            <label className="block"><div className="text-xs font-medium mb-1">Scope note</div>
              <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What exactly should the vendor quote for?" />
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={invite} disabled={saving}>{saving && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}Send invite</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ProposalDocs({ proposalId }: { proposalId: string }) {
  const [docs, setDocs] = useState<{ id: string; title: string; file_path: string | null; file_url: string | null }[]>([]);
  useEffect(() => {
    supabase.from("tender_bid_proposal_docs").select("id,title,file_path,file_url").eq("proposal_id", proposalId)
      .then(({ data }) => setDocs((data ?? []) as any));
  }, [proposalId]);

  async function open(d: { file_path: string | null; file_url: string | null }) {
    if (d.file_url) return window.open(d.file_url, "_blank");
    if (!d.file_path) return;
    const { data } = await supabase.storage.from("documents").createSignedUrl(d.file_path, 300);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank");
  }

  if (docs.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2 pt-1">
      {docs.map((d) => (
        <Button key={d.id} size="sm" variant="outline" onClick={() => open(d)}>
          <FileText className="h-3.5 w-3.5 mr-1" />{d.title}
        </Button>
      ))}
    </div>
  );
}
