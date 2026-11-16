import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Loader2, Save, Send, Upload, FileText, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

export const Route = createFileRoute("/vendor/tenders/$tenderId")({
  head: () => ({
    meta: [
      { title: "Submit Proposal — Vendor Portal" },
      { name: "description", content: "Enter your price, completion period and notes, attach documents and submit your proposal for this tender." },
      { property: "og:title", content: "Submit Proposal — Vendor Portal" },
      { property: "og:description", content: "Enter your price, attach documents and submit your tender proposal." },
    ],
  }),
  component: VendorProposal,
});

type Tender = {
  id: string; tender_no: string | null; title: string | null; category: string | null;
  submission_deadline: string | null; estimated_value: number | null; location: string | null;
};
type Proposal = {
  id?: string; price: number | null; currency: string; validity_days: number | null;
  delivery_weeks: number | null; technical_notes: string | null; commercial_notes: string | null;
  status: string; submitted_at: string | null; decision_notes: string | null;
};

const empty: Proposal = {
  price: null, currency: "INR", validity_days: 90, delivery_weeks: null,
  technical_notes: "", commercial_notes: "", status: "draft", submitted_at: null, decision_notes: null,
};

function VendorProposal() {
  const { tenderId } = Route.useParams();
  const [tender, setTender] = useState<Tender | null>(null);
  const [invite, setInvite] = useState<{ id: string; due_at: string | null; scope_note: string | null } | null>(null);
  const [proposal, setProposal] = useState<Proposal>(empty);
  const [docs, setDocs] = useState<{ id: string; title: string; file_path: string | null }[]>([]);
  const [vendorId, setVendorId] = useState<string | null>(null);
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function load() {
    const { data: inv } = await supabase
      .from("tender_bid_invites").select("id,due_at,scope_note,vendor_id,company_id")
      .eq("tender_id", tenderId).maybeSingle();
    if (inv) {
      setInvite({ id: inv.id, due_at: inv.due_at, scope_note: inv.scope_note });
      setVendorId(inv.vendor_id);
      setCompanyId(inv.company_id);
    }
    const { data: t } = await supabase
      .from("tenders").select("id,tender_no,title,category,submission_deadline,estimated_value,location")
      .eq("id", tenderId).maybeSingle();
    setTender((t ?? null) as Tender | null);

    const { data: p } = await supabase
      .from("tender_bid_proposals")
      .select("id,price,currency,validity_days,delivery_weeks,technical_notes,commercial_notes,status,submitted_at,decision_notes")
      .eq("tender_id", tenderId).maybeSingle();
    if (p) {
      setProposal({ ...(p as any), currency: (p as any).currency ?? "INR" });
      const { data: d } = await supabase
        .from("tender_bid_proposal_docs").select("id,title,file_path").eq("proposal_id", (p as any).id);
      setDocs((d ?? []) as any);
    }
    setLoading(false);
  }
  useEffect(() => { load(); }, [tenderId]);

  const locked = proposal.status === "accepted" || proposal.status === "rejected";

  async function persist(status?: "draft" | "submitted") {
    if (!vendorId) return toast.error("You are not invited to this tender");
    setSaving(true);
    try {
      const payload: any = {
        tender_id: tenderId,
        vendor_id: vendorId,
        company_id: companyId,
        price: proposal.price,
        currency: proposal.currency || "INR",
        validity_days: proposal.validity_days,
        delivery_weeks: proposal.delivery_weeks,
        technical_notes: proposal.technical_notes || null,
        commercial_notes: proposal.commercial_notes || null,
        status: status ?? proposal.status,
      };
      if (status === "submitted") {
        if (proposal.price === null || Number.isNaN(proposal.price)) throw new Error("Enter your price before submitting");
        payload.submitted_at = new Date().toISOString();
      }
      if (proposal.id) {
        const { error } = await supabase.from("tender_bid_proposals").update(payload).eq("id", proposal.id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("tender_bid_proposals").insert(payload).select("id").single();
        if (error) throw error;
        setProposal((prev) => ({ ...prev, id: data.id }));
      }
      if (status === "submitted" && invite) {
        await supabase.from("tender_bid_invites").update({ status: "responded", responded_at: new Date().toISOString() }).eq("id", invite.id);
      }
      toast.success(status === "submitted" ? "Proposal submitted" : "Draft saved");
      load();
    } catch (e: any) {
      toast.error(e.message);
    } finally { setSaving(false); }
  }

  async function upload(file: File) {
    if (!vendorId) return;
    let proposalId = proposal.id;
    if (!proposalId) { await persist("draft"); proposalId = proposal.id; }
    if (!proposalId) return toast.error("Save your draft first, then attach documents");
    const path = `tender-bids/${tenderId}/${vendorId}/${Date.now()}-${file.name}`;
    const { error: upErr } = await supabase.storage.from("documents").upload(path, file);
    if (upErr) return toast.error(upErr.message);
    const { data: userRes } = await supabase.auth.getUser();
    const { error } = await supabase.from("tender_bid_proposal_docs").insert({
      proposal_id: proposalId, title: file.name, file_path: path,
      size_bytes: file.size, uploaded_by: userRes.user?.id ?? null,
    });
    if (error) return toast.error(error.message);
    toast.success("Document attached");
    load();
  }

  async function removeDoc(id: string, path: string | null) {
    if (path) await supabase.storage.from("documents").remove([path]);
    await supabase.from("tender_bid_proposal_docs").delete().eq("id", id);
    load();
  }

  if (loading) return <div className="p-8 grid place-items-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;

  if (!invite) {
    return (
      <Card className="p-8 text-center space-y-3">
        <p className="text-muted-foreground">You have not been invited to bid on this tender.</p>
        <Button variant="outline" asChild><Link to="/vendor/tenders">Back to invitations</Link></Button>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" asChild>
        <Link to="/vendor/tenders"><ArrowLeft className="h-4 w-4 mr-1" />Back to invitations</Link>
      </Button>

      <Card className="p-4 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-semibold">{tender?.title ?? "Tender"}</h1>
          {tender?.tender_no && <Badge variant="outline">{tender.tender_no}</Badge>}
          <Badge>{proposal.status}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          {tender?.location && `${tender.location} · `}
          {tender?.submission_deadline && `Tender closes ${format(new Date(tender.submission_deadline), "dd MMM yyyy")}`}
          {invite.due_at && ` · Respond by ${format(new Date(invite.due_at), "dd MMM yyyy HH:mm")}`}
        </p>
        {invite.scope_note && <p className="text-sm pt-1">{invite.scope_note}</p>}
        {proposal.decision_notes && <p className="text-sm text-muted-foreground">Buyer note: {proposal.decision_notes}</p>}
      </Card>

      <Card className="p-4 space-y-3">
        <h2 className="font-medium">Your proposal</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block"><div className="text-xs font-medium mb-1">Your price *</div>
            <Input type="number" disabled={locked} value={proposal.price ?? ""}
              onChange={(e) => setProposal({ ...proposal, price: e.target.value === "" ? null : Number(e.target.value) })} />
          </label>
          <label className="block"><div className="text-xs font-medium mb-1">Currency</div>
            <Input disabled={locked} value={proposal.currency}
              onChange={(e) => setProposal({ ...proposal, currency: e.target.value })} />
          </label>
          <label className="block"><div className="text-xs font-medium mb-1">Price valid for (days)</div>
            <Input type="number" disabled={locked} value={proposal.validity_days ?? ""}
              onChange={(e) => setProposal({ ...proposal, validity_days: e.target.value === "" ? null : Number(e.target.value) })} />
          </label>
          <label className="block"><div className="text-xs font-medium mb-1">Completion period (weeks)</div>
            <Input type="number" disabled={locked} value={proposal.delivery_weeks ?? ""}
              onChange={(e) => setProposal({ ...proposal, delivery_weeks: e.target.value === "" ? null : Number(e.target.value) })} />
          </label>
          <label className="block sm:col-span-2"><div className="text-xs font-medium mb-1">Technical notes</div>
            <Textarea rows={3} disabled={locked} value={proposal.technical_notes ?? ""}
              onChange={(e) => setProposal({ ...proposal, technical_notes: e.target.value })} />
          </label>
          <label className="block sm:col-span-2"><div className="text-xs font-medium mb-1">Commercial notes</div>
            <Textarea rows={3} disabled={locked} value={proposal.commercial_notes ?? ""}
              onChange={(e) => setProposal({ ...proposal, commercial_notes: e.target.value })} />
          </label>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-medium">Documents</div>
          {docs.map((d) => (
            <div key={d.id} className="flex items-center justify-between rounded-md border p-2 text-sm">
              <span className="flex items-center gap-2 min-w-0"><FileText className="h-4 w-4 shrink-0" /><span className="truncate">{d.title}</span></span>
              {!locked && (
                <Button size="sm" variant="ghost" className="text-destructive" onClick={() => removeDoc(d.id, d.file_path)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          ))}
          {!locked && (
            <>
              <input ref={fileRef} type="file" className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
              <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
                <Upload className="h-4 w-4 mr-1" />Attach document
              </Button>
            </>
          )}
        </div>

        {!locked && (
          <div className="flex flex-wrap gap-2 pt-1">
            <Button variant="outline" onClick={() => persist("draft")} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />}Save draft
            </Button>
            <Button onClick={() => persist("submitted")} disabled={saving}>
              <Send className="h-4 w-4 mr-1" />{proposal.status === "submitted" ? "Resubmit" : "Submit proposal"}
            </Button>
          </div>
        )}
        {locked && <p className="text-sm text-muted-foreground">This proposal has been {proposal.status} and can no longer be edited.</p>}
      </Card>
    </div>
  );
}
