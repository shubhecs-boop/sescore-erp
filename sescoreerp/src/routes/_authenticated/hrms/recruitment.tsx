import { createFileRoute } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ListPageShell } from "@/components/module-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger, DrawerFooter } from "@/components/detail-drawer";
import { toast } from "sonner";
import { Plus, Loader2, Briefcase, UserPlus, Layers } from "lucide-react";

export const Route = createFileRoute("/_authenticated/hrms/recruitment")({
  component: withRoleGate("/hrms/recruitment", RecruitmentPage),
});

const STAGES = ["applied", "screening", "interview", "offer", "hired", "rejected", "withdrawn"] as const;
type Stage = (typeof STAGES)[number];

interface Job { id: string; title: string; department: string | null; location: string | null; status: string; headcount: number; opens_at: string | null; closes_at: string | null; }
interface Candidate { id: string; full_name: string; email: string | null; phone: string | null; source: string | null; expected_ctc: number | null; }
interface Application { id: string; job_id: string; candidate_id: string; stage: Stage; rating: number | null; applied_at: string;
  recruitment_jobs?: { title: string }; recruitment_candidates?: { full_name: string }; }

function RecruitmentPage() {
  const [tab, setTab] = useState("jobs");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [cands, setCands] = useState<Candidate[]>([]);
  const [apps, setApps] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [j, c, a] = await Promise.all([
      supabase.from("recruitment_jobs").select("*").order("created_at", { ascending: false }),
      supabase.from("recruitment_candidates").select("*").order("created_at", { ascending: false }),
      supabase.from("recruitment_applications").select("*, recruitment_jobs(title), recruitment_candidates(full_name)").order("applied_at", { ascending: false }),
    ]);
    setJobs((j.data ?? []) as Job[]);
    setCands((c.data ?? []) as Candidate[]);
    setApps((a.data ?? []) as Application[]);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  return (
    <ListPageShell title="Recruitment / ATS" subtitle={`${jobs.length} jobs · ${cands.length} candidates · ${apps.length} applications`} action={null}>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="jobs"><Briefcase className="h-4 w-4 mr-1" /> Jobs</TabsTrigger>
          <TabsTrigger value="candidates"><UserPlus className="h-4 w-4 mr-1" /> Candidates</TabsTrigger>
          <TabsTrigger value="pipeline"><Layers className="h-4 w-4 mr-1" /> Pipeline</TabsTrigger>
        </TabsList>

        <TabsContent value="jobs" className="mt-4">
          <div className="flex justify-end mb-3"><JobDrawer onSaved={load} /></div>
          {loading ? <Spinner /> : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {jobs.map((j) => (
                <Card key={j.id}><CardContent className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold">{j.title}</p>
                    <Badge variant={j.status === "open" ? "default" : "secondary"}>{j.status}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{j.department || "—"} · {j.location || "—"}</p>
                  <p className="text-xs mt-2">Headcount: <strong>{j.headcount}</strong></p>
                </CardContent></Card>
              ))}
              {jobs.length === 0 && <EmptyCard text="No jobs posted yet." />}
            </div>
          )}
        </TabsContent>

        <TabsContent value="candidates" className="mt-4">
          <div className="flex justify-end mb-3"><CandidateDrawer onSaved={load} /></div>
          {loading ? <Spinner /> : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {cands.map((c) => (
                <Card key={c.id}><CardContent className="p-4">
                  <p className="font-semibold">{c.full_name}</p>
                  <p className="text-xs text-muted-foreground">{c.email || "—"} · {c.phone || "—"}</p>
                  <p className="text-xs mt-1">Source: {c.source || "—"}</p>
                  {c.expected_ctc != null && <p className="text-xs mt-1">Expected CTC ₹{Number(c.expected_ctc).toLocaleString("en-IN")}</p>}
                </CardContent></Card>
              ))}
              {cands.length === 0 && <EmptyCard text="No candidates yet." />}
            </div>
          )}
        </TabsContent>

        <TabsContent value="pipeline" className="mt-4">
          <div className="flex justify-end mb-3"><ApplicationDrawer jobs={jobs} cands={cands} onSaved={load} /></div>
          {loading ? <Spinner /> : (
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
              {STAGES.map((s) => {
                const list = apps.filter((a) => a.stage === s);
                return (
                  <Card key={s}><CardContent className="p-3">
                    <p className="text-xs font-semibold capitalize mb-2">{s} <Badge variant="outline" className="ml-1">{list.length}</Badge></p>
                    <div className="space-y-2">
                      {list.map((a) => (
                        <div key={a.id} className="rounded-md border p-2 text-xs">
                          <p className="font-medium truncate">{a.recruitment_candidates?.full_name}</p>
                          <p className="text-muted-foreground truncate">{a.recruitment_jobs?.title}</p>
                          <StageSelect appId={a.id} value={a.stage} onSaved={load} />
                        </div>
                      ))}
                    </div>
                  </CardContent></Card>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </ListPageShell>
  );
}

function Spinner() { return <div className="grid place-items-center h-32"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>; }
function EmptyCard({ text }: { text: string }) { return <Card><CardContent className="p-6 text-sm text-muted-foreground text-center">{text}</CardContent></Card>; }

function StageSelect({ appId, value, onSaved }: { appId: string; value: Stage; onSaved: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Select value={value} onValueChange={async (v) => {
      setBusy(true);
      const { error } = await supabase.from("recruitment_applications").update({ stage: v as Stage }).eq("id", appId);
      setBusy(false);
      if (error) toast.error(error.message); else { toast.success("Stage updated"); onSaved(); }
    }}>
      <SelectTrigger className="h-7 mt-1.5 text-[11px]"><SelectValue /></SelectTrigger>
      <SelectContent>{STAGES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
    </Select>
  );
}

function JobDrawer({ onSaved }: { onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [f, setF] = useState({ title: "", department: "", location: "", headcount: "1", job_description: "", project_id: "", joining_date: "", expected_output: "" });

  useEffect(() => {
    if (open) {
      supabase.from("projects").select("id, name").eq("status", "active").order("name").then(({ data }) => {
        if (data) setProjects(data);
      });
    }
  }, [open]);
  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild><Button><Plus className="h-4 w-4 mr-1" /> Raise Request</Button></DrawerTrigger>
      <DrawerContent>
        <DrawerHeader><DrawerTitle>New Recruitment Request</DrawerTitle></DrawerHeader>
        <form className="grid gap-3" onSubmit={async (e) => {
          e.preventDefault(); setBusy(true);
          
          let finalDescription = f.job_description || "";
          const meta = [];
          if (f.project_id) {
            const p = projects.find(x => x.id === f.project_id);
            if (p) meta.push(`Project: ${p.name}`);
          }
          if (f.joining_date) meta.push(`Expected Joining Date: ${f.joining_date}`);
          if (f.expected_output) meta.push(`Expected Output & Timeline: ${f.expected_output}`);
          
          if (meta.length > 0) {
            finalDescription = `${meta.join("\n")}\n\n${finalDescription}`.trim();
          }

          const { error } = await supabase.from("recruitment_jobs").insert({
            title: f.title, department: f.department || null, location: f.location || null,
            headcount: Number(f.headcount) || 1, job_description: finalDescription || null,
            status: "requested" // New jobs start as requested so HR can review
          });
          setBusy(false);
          if (error) toast.error(error.message);
          else { toast.success("Job request raised"); setOpen(false); setF({ title: "", department: "", location: "", headcount: "1", job_description: "", project_id: "", joining_date: "", expected_output: "" }); onSaved(); }
        }}>
          <div><Label>Role / Title *</Label><Input required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Department</Label><Input value={f.department} onChange={(e) => setF({ ...f, department: e.target.value })} /></div>
            <div><Label>Headcount</Label><Input type="number" min="1" value={f.headcount} onChange={(e) => setF({ ...f, headcount: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>For Project (Optional)</Label>
              <Select value={f.project_id} onValueChange={(v) => setF({ ...f, project_id: v })}>
                <SelectTrigger><SelectValue placeholder="Select project..." /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">-- General / Not project specific --</SelectItem>
                  {projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div><Label>Expected Joining Date</Label><Input type="date" value={f.joining_date} onChange={(e) => setF({ ...f, joining_date: e.target.value })} /></div>
          </div>
          <div><Label>Expected Output & Timeline</Label><Textarea rows={2} placeholder="What output is expected from this resource and by when?" value={f.expected_output} onChange={(e) => setF({ ...f, expected_output: e.target.value })} /></div>
          <div><Label>Additional Details / JD</Label><Textarea rows={3} value={f.job_description} onChange={(e) => setF({ ...f, job_description: e.target.value })} /></div>
          <DrawerFooter><Button type="submit" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Post"}</Button></DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}

function CandidateDrawer({ onSaved }: { onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ full_name: "", email: "", phone: "", source: "", expected_ctc: "", current_employer: "" });
  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild><Button><Plus className="h-4 w-4 mr-1" /> Add candidate</Button></DrawerTrigger>
      <DrawerContent>
        <DrawerHeader><DrawerTitle>New candidate</DrawerTitle></DrawerHeader>
        <form className="grid gap-3" onSubmit={async (e) => {
          e.preventDefault(); setBusy(true);
          const { error } = await supabase.from("recruitment_candidates").insert({
            full_name: f.full_name, email: f.email || null, phone: f.phone || null, source: f.source || null,
            expected_ctc: f.expected_ctc ? Number(f.expected_ctc) : null, current_employer: f.current_employer || null,
          });
          setBusy(false);
          if (error) toast.error(error.message);
          else { toast.success("Candidate added"); setOpen(false); setF({ full_name: "", email: "", phone: "", source: "", expected_ctc: "", current_employer: "" }); onSaved(); }
        }}>
          <div><Label>Full name *</Label><Input required value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Email</Label><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
            <div><Label>Phone</Label><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Source</Label><Input placeholder="Naukri, referral…" value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} /></div>
            <div><Label>Expected CTC (₹)</Label><Input type="number" value={f.expected_ctc} onChange={(e) => setF({ ...f, expected_ctc: e.target.value })} /></div>
          </div>
          <div><Label>Current employer</Label><Input value={f.current_employer} onChange={(e) => setF({ ...f, current_employer: e.target.value })} /></div>
          <DrawerFooter><Button type="submit" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}</Button></DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}

function ApplicationDrawer({ jobs, cands, onSaved }: { jobs: Job[]; cands: Candidate[]; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [job, setJob] = useState(""); const [cand, setCand] = useState("");
  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild><Button disabled={!jobs.length || !cands.length}><Plus className="h-4 w-4 mr-1" /> New application</Button></DrawerTrigger>
      <DrawerContent>
        <DrawerHeader><DrawerTitle>Add application</DrawerTitle></DrawerHeader>
        <form className="grid gap-3" onSubmit={async (e) => {
          e.preventDefault(); if (!job || !cand) return; setBusy(true);
          const { error } = await supabase.from("recruitment_applications").insert({ job_id: job, candidate_id: cand, stage: "applied" });
          setBusy(false);
          if (error) toast.error(error.message);
          else { toast.success("Application created"); setOpen(false); setJob(""); setCand(""); onSaved(); }
        }}>
          <div>
            <Label>Job *</Label>
            <Select value={job} onValueChange={setJob}><SelectTrigger><SelectValue placeholder="Choose job" /></SelectTrigger>
              <SelectContent>{jobs.map((j) => <SelectItem key={j.id} value={j.id}>{j.title}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label>Candidate *</Label>
            <Select value={cand} onValueChange={setCand}><SelectTrigger><SelectValue placeholder="Choose candidate" /></SelectTrigger>
              <SelectContent>{cands.map((c) => <SelectItem key={c.id} value={c.id}>{c.full_name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <DrawerFooter><Button type="submit" disabled={busy || !job || !cand}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}</Button></DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
