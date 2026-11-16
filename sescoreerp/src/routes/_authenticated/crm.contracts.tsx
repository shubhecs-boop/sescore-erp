import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Plus, Receipt, Send, Lock, Unlock } from "lucide-react";
import { toast } from "sonner";
import { ApprovalTrail } from "@/components/approval-trail";
import { ChangeHistory } from "@/components/change-history";
import { submitForReview } from "@/lib/approvals.functions";
import { Can } from "@/components/role-gate";
import { ClientPoUpload, matchClientId } from "@/components/crm/client-po-upload";

export const Route = createFileRoute("/_authenticated/crm/contracts")({ component: ContractsPage });

const STATUSES = ["draft", "active", "completed", "terminated"] as const;
const APPROVAL_TONE: Record<string, string> = {
  draft: "bg-muted text-muted-foreground border-border",
  pending_review: "bg-amber-500/10 text-amber-600 border-amber-500/30",
  approved: "bg-emerald-500/10 text-emerald-600 border-emerald-500/30",
  rejected: "bg-rose-500/10 text-rose-600 border-rose-500/30",
};

function ContractsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const submitFn = useServerFn(submitForReview);

  const submit = useMutation({
    mutationFn: async (c: any) => submitFn({ data: { entity: "contract", id: c.id } }),
    onSuccess: () => { toast.success("Submitted for review"); qc.invalidateQueries({ queryKey: ["contracts"] }); qc.invalidateQueries({ queryKey: ["approvals", "contract"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const unlock = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("contracts").update({ approval_status: "draft" }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_d, id) => {
      toast.success("Unlocked. Edit, then re-submit for review.");
      qc.invalidateQueries({ queryKey: ["contracts"] });
      setEditing((cur: any) => (cur?.id === id ? { ...cur, approval_status: "draft" } : cur));
    },
    onError: (e: any) => toast.error(e.message),
  });

  const isLocked = editing?.approval_status === "approved";

  const { data: contracts = [] } = useQuery({
    queryKey: ["contracts"],
    queryFn: async () => (await supabase.from("contracts").select("*, clients(name), projects(name), quotations(quote_no)").order("created_at", { ascending: false })).data ?? [],
  });
  const { data: clients = [] } = useQuery({ queryKey: ["clients-list"], queryFn: async () => (await supabase.from("clients").select("id,name").order("name")).data ?? [] });
  const { data: projects = [] } = useQuery({ queryKey: ["projects-list"], queryFn: async () => (await supabase.from("projects").select("id,name").order("name")).data ?? [] });
  const { data: quotes = [] } = useQuery({ queryKey: ["quotes-list"], queryFn: async () => (await supabase.from("quotations").select("id,quote_no,total").order("created_at", { ascending: false })).data ?? [] });

  function openNew() {
    setEditing({ contract_no: `C-${Date.now().toString().slice(-6)}`, status: "draft", value: 0, title: "" });
    setOpen(true);
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!editing.contract_no || !editing.title) throw new Error("Contract # and title required");
      const payload = { ...editing };
      delete payload.clients; delete payload.projects; delete payload.quotations;
      const { id, ...p } = payload;
      const { error } = id
        ? await supabase.from("contracts").update(p).eq("id", id)
        : await supabase.from("contracts").insert(p);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Saved"); setOpen(false); qc.invalidateQueries({ queryKey: ["contracts"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  async function generateInvoice(c: any) {
    if (c.approval_status !== "approved") { toast.error("Contract must be approved first"); return; }
    if (!c.client_id) { toast.error("Contract needs a client"); return; }
    const inv_no = `INV-${Date.now().toString().slice(-6)}`;
    const { error } = await supabase.from("gst_invoices").insert({
      invoice_no: inv_no, client_id: c.client_id, project_id: c.project_id,
      basic_amount: c.value, total: c.value, status: "draft", invoice_date: new Date().toISOString().slice(0, 10),
    });
    if (error) { toast.error(error.message); return; }
    toast.success(`Invoice ${inv_no} created`);
  }

  return (
    <div>
      <PageHeader title="Contracts" subtitle="Signed agreements & engagements" action={<Button onClick={openNew}><Plus className="h-4 w-4 mr-1" /> New Contract</Button>} />

      <div className="grid gap-3 mt-4">
        {(contracts as any[]).map((c) => (
          <Card key={c.id} className="cursor-pointer hover:bg-accent/30" onClick={() => { setEditing(c); setOpen(true); }}>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold">{c.contract_no}</span>
                  <Badge variant="outline">{c.status}</Badge>
                  <Badge variant="outline" className={APPROVAL_TONE[c.approval_status ?? "draft"]}>
                    {(c.approval_status ?? "draft").replace("_", " ")}
                  </Badge>
                </div>
                <div className="text-sm text-muted-foreground">{c.title} · {c.clients?.name || "—"} · {c.projects?.name || "—"}</div>
                {c.quotations && <div className="text-xs text-muted-foreground">From quote {c.quotations.quote_no}</div>}
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="font-semibold">₹{Number(c.value).toLocaleString("en-IN")}</div>
                  <div className="text-xs text-muted-foreground">{c.start_date || "—"} → {c.end_date || "—"}</div>
                </div>
                {c.approval_status === "draft" && (
                  <Can action="contract.submit">
                    <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); submit.mutate(c); }} disabled={submit.isPending}>
                      <Send className="h-4 w-4 mr-1" /> Submit
                    </Button>
                  </Can>
                )}
                <Button size="sm" variant="outline"
                  disabled={c.approval_status !== "approved"}
                  title={c.approval_status !== "approved" ? "Contract must be approved first" : ""}
                  onClick={(e) => { e.stopPropagation(); generateInvoice(c); }}>
                  <Receipt className="h-4 w-4 mr-1" /> Invoice
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
        {!contracts.length && <div className="text-center text-muted-foreground py-12">No contracts yet.</div>}
      </div>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>{editing?.id ? "Edit" : "New"} Contract</DrawerTitle></DrawerHeader>
          <DrawerBody>
            {editing && (
              <Tabs defaultValue="details">
                <TabsList>
                  <TabsTrigger value="details">Details</TabsTrigger>
                  {editing.id && <TabsTrigger value="approvals">Approvals & History</TabsTrigger>}
                </TabsList>
                <TabsContent value="details" className="mt-4 space-y-3">
                  {!isLocked && (
                    <ClientPoUpload
                      onExtracted={(po, path) => setEditing((cur: any) => ({
                        ...cur,
                        title: cur.title || po.title || (po.po_number ? `Client PO ${po.po_number}` : cur.title),
                        value: po.total_value ?? cur.value,
                        start_date: po.start_date ?? po.po_date ?? cur.start_date,
                        end_date: po.end_date ?? cur.end_date,
                        signed_on: po.po_date ?? cur.signed_on,
                        payment_terms: cur.payment_terms || po.payment_terms || cur.payment_terms,
                        scope: cur.scope || [po.po_number ? `Client PO no.: ${po.po_number}` : null, po.scope, po.line_items?.length ? "Items:\n" + po.line_items.map((l) => `• ${l.description}${l.qty ? ` — ${l.qty}${l.unit ? " " + l.unit : ""}` : ""}${l.amount ? ` — ₹${Number(l.amount).toLocaleString("en-IN")}` : ""}`).join("\n") : null].filter(Boolean).join("\n\n") || cur.scope,
                        client_id: cur.client_id || matchClientId(clients as any[], po.client_name) || cur.client_id,
                        document_url: path,
                      }))}
                    />
                  )}
                {isLocked && (
                  <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 flex items-start gap-3">
                    <Lock className="h-4 w-4 mt-0.5 text-emerald-700" />
                    <div className="flex-1 text-sm">
                      <p className="font-medium text-emerald-800">Approved & locked</p>
                      <p className="text-xs text-emerald-700/80">Critical fields can't be edited. Unlock to edit, then re-submit for review.</p>
                    </div>
                    <Can action="contract.submit">
                      <Button size="sm" variant="outline" onClick={() => unlock.mutate(editing.id)} disabled={unlock.isPending}>
                        <Unlock className="h-4 w-4 mr-1" /> Unlock to edit
                      </Button>
                    </Can>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                <div><Label>Contract #</Label><Input disabled={isLocked} value={editing.contract_no ?? ""} onChange={(e) => setEditing({ ...editing, contract_no: e.target.value })} /></div>
                <div><Label>Title</Label><Input disabled={isLocked} value={editing.title ?? ""} onChange={(e) => setEditing({ ...editing, title: e.target.value })} /></div>
                <div>
                  <Label>Quotation</Label>
                  <select disabled={isLocked} className="w-full h-9 rounded-md border bg-background px-2 disabled:opacity-60" value={editing.quotation_id ?? ""} onChange={(e) => {
                    const q = (quotes as any[]).find((x) => x.id === e.target.value);
                    setEditing({ ...editing, quotation_id: e.target.value || null, value: q?.total ?? editing.value });
                  }}>
                    <option value="">—</option>
                    {(quotes as any[]).map((q) => <option key={q.id} value={q.id}>{q.quote_no} (₹{q.total})</option>)}
                  </select>
                </div>
                <div>
                  <Label>Client</Label>
                  <select disabled={isLocked} className="w-full h-9 rounded-md border bg-background px-2 disabled:opacity-60" value={editing.client_id ?? ""} onChange={(e) => setEditing({ ...editing, client_id: e.target.value || null })}>
                    <option value="">—</option>
                    {(clients as any[]).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <Label>Project</Label>
                  <select disabled={isLocked} className="w-full h-9 rounded-md border bg-background px-2 disabled:opacity-60" value={editing.project_id ?? ""} onChange={(e) => setEditing({ ...editing, project_id: e.target.value || null })}>
                    <option value="">—</option>
                    {(projects as any[]).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div>
                  <Label>Status</Label>
                  <select className="w-full h-9 rounded-md border bg-background px-2" value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value })}>
                    {STATUSES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </div>
                <div><Label>Start Date</Label><Input disabled={isLocked} type="date" value={editing.start_date ?? ""} onChange={(e) => setEditing({ ...editing, start_date: e.target.value })} /></div>
                <div><Label>End Date</Label><Input disabled={isLocked} type="date" value={editing.end_date ?? ""} onChange={(e) => setEditing({ ...editing, end_date: e.target.value })} /></div>
                <div><Label>Value (₹)</Label><Input disabled={isLocked} type="number" value={editing.value ?? 0} onChange={(e) => setEditing({ ...editing, value: Number(e.target.value) })} /></div>
                <div><Label>Signed On</Label><Input disabled={isLocked} type="date" value={editing.signed_on ?? ""} onChange={(e) => setEditing({ ...editing, signed_on: e.target.value })} /></div>
                <div className="col-span-2"><Label>Payment Terms</Label><textarea disabled={isLocked} className="w-full min-h-16 rounded-md border bg-background p-2 disabled:opacity-60" value={editing.payment_terms ?? ""} onChange={(e) => setEditing({ ...editing, payment_terms: e.target.value })} /></div>
                <div className="col-span-2"><Label>Scope</Label><textarea disabled={isLocked} className="w-full min-h-20 rounded-md border bg-background p-2 disabled:opacity-60" value={editing.scope ?? ""} onChange={(e) => setEditing({ ...editing, scope: e.target.value })} /></div>
                </div>
                </TabsContent>
                {editing.id && (
                  <TabsContent value="approvals" className="space-y-4 mt-4">
                    <ApprovalTrail entityType="contract" entityId={editing.id} />
                    <ChangeHistory entityType="contract" entityId={editing.id} />
                  </TabsContent>
                )}
              </Tabs>
            )}
          </DrawerBody>
          <DrawerFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            {editing?.id && editing.approval_status === "draft" && (
              <Can action="contract.submit">
                <Button variant="outline" onClick={() => submit.mutate(editing)} disabled={submit.isPending}>
                  <Send className="h-4 w-4 mr-1" /> Submit for Review
                </Button>
              </Can>
            )}
            {isLocked ? (
              <Can action="contract.submit">
                <Button onClick={() => unlock.mutate(editing.id)} disabled={unlock.isPending}>
                  <Unlock className="h-4 w-4 mr-1" /> Unlock to edit
                </Button>
              </Can>
            ) : (
              <Button onClick={() => save.mutate()} disabled={save.isPending}>Save</Button>
            )}
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
