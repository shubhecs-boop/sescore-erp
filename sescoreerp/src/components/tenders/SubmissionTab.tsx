import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { initDesignFlow } from "@/lib/design-flow.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Loader2, Upload, CheckCircle2, Trophy, XCircle, FileText, FolderKanban } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

const LOST_REASONS = ["price", "technical", "eligibility", "delivery", "client_relationship", "withdrew", "other"] as const;

export function SubmissionTab({ tenderId, tender, reload }: { tenderId: string; tender: any; reload: () => void }) {
  const navigate = useNavigate();
  const initDesignFn = useServerFn(initDesignFlow);
  const [busy, setBusy] = useState(false);
  const [promoting, setPromoting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [sub, setSub] = useState({
    submitted_at: tender.submitted_at ? new Date(tender.submitted_at).toISOString().slice(0, 16) : "",
    submission_ref_no: tender.submission_ref_no ?? "",
    submission_notes: tender.submission_notes ?? "",
  });
  const [out, setOut] = useState({
    status: tender.status as string,
    our_rank: tender.our_rank ?? "",
    l1_bidder: tender.l1_bidder ?? "",
    l1_price: tender.l1_price ?? "",
    awarded_value: tender.awarded_value ?? "",
    lost_reason: tender.lost_reason ?? "",
    outcome_notes: tender.outcome_notes ?? "",
  });

  useEffect(() => {
    setSub({
      submitted_at: tender.submitted_at ? new Date(tender.submitted_at).toISOString().slice(0, 16) : "",
      submission_ref_no: tender.submission_ref_no ?? "",
      submission_notes: tender.submission_notes ?? "",
    });
    setOut({
      status: tender.status,
      our_rank: tender.our_rank ?? "",
      l1_bidder: tender.l1_bidder ?? "",
      l1_price: tender.l1_price ?? "",
      awarded_value: tender.awarded_value ?? "",
      lost_reason: tender.lost_reason ?? "",
      outcome_notes: tender.outcome_notes ?? "",
    });
  }, [tender]);

  async function uploadProof(file: File) {
    setUploading(true);
    try {
      const ts = new Date().toISOString().replace(/[:.]/g, "-");
      const ext = file.name.split(".").pop() || "pdf";
      const path = `tenders/${tenderId}/submission-proof-${ts}.${ext}`;
      const up = await supabase.storage.from("documents").upload(path, file, { contentType: file.type, upsert: false });
      if (up.error) throw up.error;
      const { data: signed } = await supabase.storage.from("documents").createSignedUrl(path, 60 * 60 * 24 * 365);
      const { error } = await supabase.from("tenders").update({
        submission_proof_url: signed?.signedUrl ?? null,
        submission_proof_path: path,
      }).eq("id", tenderId);
      if (error) throw error;
      toast.success("Proof uploaded");
      reload();
    } catch (e: any) { toast.error(e.message); }
    finally { setUploading(false); }
  }

  async function recordSubmission() {
    setBusy(true);
    try {
      const patch: any = {
        submitted_at: sub.submitted_at ? new Date(sub.submitted_at).toISOString() : new Date().toISOString(),
        submission_ref_no: sub.submission_ref_no || null,
        submission_notes: sub.submission_notes || null,
      };
      if (tender.status === "identified" || tender.status === "reviewing" || tender.status === "bidding") {
        patch.status = "submitted";
      }
      const { error } = await supabase.from("tenders").update(patch).eq("id", tenderId);
      if (error) throw error;
      toast.success("Submission recorded");
      reload();
    } catch (e: any) { toast.error(e.message); }
    finally { setBusy(false); }
  }

  async function recordOutcome() {
    setBusy(true);
    try {
      const u = await supabase.auth.getUser();
      const patch: any = {
        status: out.status,
        our_rank: out.our_rank === "" ? null : Number(out.our_rank),
        l1_bidder: out.l1_bidder || null,
        l1_price: out.l1_price === "" ? null : Number(out.l1_price),
        awarded_value: out.awarded_value === "" ? null : Number(out.awarded_value),
        lost_reason: out.status === "lost" ? (out.lost_reason || null) : null,
        outcome_notes: out.outcome_notes || null,
        outcome_recorded_at: new Date().toISOString(),
        outcome_recorded_by: u.data.user?.id,
      };
      const { error } = await supabase.from("tenders").update(patch).eq("id", tenderId);
      if (error) throw error;
      toast.success("Outcome recorded");
      reload();
    } catch (e: any) { toast.error(e.message); }
    finally { setBusy(false); }
  }

  async function convertToProject() {
    setPromoting(true);
    try {
      const { data: existing } = await supabase
        .from("projects")
        .select("id")
        .eq("tender_id", tenderId)
        .maybeSingle();

      let projectId = existing?.id;
      if (!projectId) {
        const { data: created, error } = await supabase
          .from("projects")
          .insert({
            name: tender.title,
            project_code: `PRJ-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
            client_id: tender.client_id ?? null,
            company_id: tender.company_id ?? null,
            tender_id: tenderId,
            contract_value: tender.awarded_value ?? tender.estimated_value ?? null,
            location: tender.location ?? null,
            status: "planning",
          })
          .select("id")
          .single();
        if (error) throw error;
        projectId = created.id;
      }

      await initDesignFn({
        data: {
          projectId,
          tenderId,
          flowName: tender.title,
        },
      });
      toast.success("Project & Design Flow ready");
      navigate({ to: "/projects/$projectId/design-flow", params: { projectId } });
    } catch (e: any) {
      toast.error(e?.message ?? "Could not convert tender to project");
    } finally {
      setPromoting(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-medium flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-primary" />Submission Record</h3>
          {tender.submitted_at && <Badge variant="outline">Submitted {format(new Date(tender.submitted_at), "dd MMM yyyy HH:mm")}</Badge>}
        </div>
        <div className="grid sm:grid-cols-3 gap-3">
          <div>
            <Label>Submitted at</Label>
            <Input type="datetime-local" value={sub.submitted_at} onChange={(e) => setSub({ ...sub, submitted_at: e.target.value })} />
          </div>
          <div>
            <Label>Submission ref. no</Label>
            <Input value={sub.submission_ref_no} onChange={(e) => setSub({ ...sub, submission_ref_no: e.target.value })} placeholder="Portal acknowledgement no" />
          </div>
          <div>
            <Label>Proof file</Label>
            <div className="flex gap-2 items-center">
              <Input type="file" accept="application/pdf,image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadProof(f); }} disabled={uploading} />
              {uploading && <Loader2 className="h-4 w-4 animate-spin" />}
            </div>
            {tender.submission_proof_url && (
              <a className="text-xs text-primary hover:underline inline-flex items-center gap-1 mt-1" href={tender.submission_proof_url} target="_blank" rel="noreferrer">
                <FileText className="h-3 w-3" />View current proof
              </a>
            )}
          </div>
        </div>
        <div>
          <Label>Notes</Label>
          <Textarea rows={2} value={sub.submission_notes} onChange={(e) => setSub({ ...sub, submission_notes: e.target.value })} />
        </div>
        <div><Button size="sm" onClick={recordSubmission} disabled={busy}><Upload className="h-4 w-4 mr-1" />Save submission</Button></div>
      </Card>

      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-medium flex items-center gap-2"><Trophy className="h-4 w-4 text-primary" />Post-Submission Outcome</h3>
          {tender.outcome_recorded_at && <Badge variant="outline">Updated {format(new Date(tender.outcome_recorded_at), "dd MMM yyyy")}</Badge>}
        </div>
        <div className="grid sm:grid-cols-3 gap-3">
          <div>
            <Label>Status</Label>
            <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={out.status} onChange={(e) => setOut({ ...out, status: e.target.value })}>
              {["submitted", "won", "lost", "dropped"].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <Label>Our rank (L1=1, L2=2…)</Label>
            <Input type="number" min={1} value={out.our_rank} onChange={(e) => setOut({ ...out, our_rank: e.target.value })} />
          </div>
          <div>
            <Label>Awarded value (₹)</Label>
            <Input type="number" value={out.awarded_value} onChange={(e) => setOut({ ...out, awarded_value: e.target.value })} placeholder="If won" />
          </div>
          <div>
            <Label>L1 bidder</Label>
            <Input value={out.l1_bidder} onChange={(e) => setOut({ ...out, l1_bidder: e.target.value })} />
          </div>
          <div>
            <Label>L1 price (₹)</Label>
            <Input type="number" value={out.l1_price} onChange={(e) => setOut({ ...out, l1_price: e.target.value })} />
          </div>
          {out.status === "lost" && (
            <div>
              <Label>Reason for loss</Label>
              <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={out.lost_reason} onChange={(e) => setOut({ ...out, lost_reason: e.target.value })}>
                <option value="">Select…</option>
                {LOST_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
          )}
        </div>
        <div>
          <Label>Outcome notes</Label>
          <Textarea rows={2} value={out.outcome_notes} onChange={(e) => setOut({ ...out, outcome_notes: e.target.value })} />
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <Button size="sm" onClick={recordOutcome} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : out.status === "won" ? <Trophy className="h-4 w-4 mr-1" /> : out.status === "lost" ? <XCircle className="h-4 w-4 mr-1" /> : <CheckCircle2 className="h-4 w-4 mr-1" />}
            Save outcome
          </Button>
          {tender.status === "won" && (
            <Button size="sm" variant="outline" onClick={convertToProject} disabled={promoting}>
              {promoting ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <FolderKanban className="h-4 w-4 mr-1" />}
              Create / Open Project &amp; Promote Design Flow
            </Button>
          )}
          {tender.our_rank && tender.l1_price && tender.estimated_value && (
            <span className="text-xs text-muted-foreground">
              Gap to L1: ₹{(Number(tender.l1_price) - Number(tender.estimated_value)).toLocaleString("en-IN")} ({(((Number(tender.estimated_value) - Number(tender.l1_price)) / Number(tender.l1_price)) * 100).toFixed(1)}%)
            </span>
          )}
        </div>
      </Card>
    </div>
  );
}
