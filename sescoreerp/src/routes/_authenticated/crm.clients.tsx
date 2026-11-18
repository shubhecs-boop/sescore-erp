import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ResponsiveTable } from "@/components/responsive-table";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus, Pencil, MessageSquarePlus, KeyRound, Upload } from "lucide-react";
import { ImportDrawer } from "@/components/import/import-drawer";
import { CLIENT_FIELDS, importClients } from "@/lib/crm-import";
import { Can } from "@/components/role-gate";
import { toast } from "sonner";
import { ClientLoginDrawer } from "@/components/crm/client-login-drawer";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/_authenticated/crm/clients")({ component: ClientsPage });

type Client = { id?: string; name: string; client_type?: string|null; contact_person?: string|null; email?: string|null; phone?: string|null; gstin?: string|null; address?: string|null; notes?: string|null };

function ClientsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<Client>({ name: "" });
  const [intOpen, setIntOpen] = useState<Client|null>(null);
  const [intText, setIntText] = useState(""); const [intChan, setIntChan] = useState("call");
  const [loginFor, setLoginFor] = useState<Client | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const { isAdmin } = useAuth();

  const { data: clients = [], isLoading } = useQuery({
    queryKey: ["clients"],
    queryFn: async () => (await supabase.from("clients").select("*").order("name")).data ?? [],
  });

  const { data: interactions = [] } = useQuery({
    queryKey: ["client-interactions", intOpen?.id],
    enabled: !!intOpen?.id,
    queryFn: async () => (await supabase.from("interactions").select("*").eq("entity_type", "client").eq("entity_id", intOpen!.id!).order("occurred_at", { ascending: false })).data ?? [],
  });

  const save = useMutation({
    mutationFn: async (c: Client) => {
      if (!c.name?.trim()) throw new Error("Name required");
      const { id, ...payload } = c;
      const { error } = id ? await supabase.from("clients").update(payload).eq("id", id) : await supabase.from("clients").insert(payload);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Saved"); setOpen(false); qc.invalidateQueries({ queryKey: ["clients"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const addInt = useMutation({
    mutationFn: async () => {
      if (!intText.trim() || !intOpen?.id) throw new Error("Summary required");
      const { error } = await supabase.from("interactions").insert({ entity_type: "client", entity_id: intOpen.id, summary: intText, channel: intChan });
      if (error) throw error;
    },
    onSuccess: () => { setIntText(""); qc.invalidateQueries({ queryKey: ["client-interactions", intOpen?.id] }); toast.success("Logged"); },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div>
      <PageHeader title="Clients" subtitle="Customer master with full interaction history."
        action={<div className="flex flex-wrap gap-2">
          <Can action="client.write"><Button variant="outline" onClick={() => setImportOpen(true)}><Upload className="h-4 w-4 mr-2" />Upload existing clients</Button></Can>
          <Button onClick={() => { setEdit({ name: "" }); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />New client</Button>
        </div>} />

      <ImportDrawer open={importOpen} onOpenChange={(o) => { setImportOpen(o); if (!o) qc.invalidateQueries({ queryKey: ["clients"] }); }}
        title="Upload existing clients" templateName="clients-import-template.xlsx" fields={CLIENT_FIELDS}
        description="Bring your customer master from Excel, Tally or another CRM. Clients with the same name or GSTIN as an existing one are skipped."
        help="Tip: export the customer / party list from Tally or your old CRM as Excel. Columns don't need to match exactly; you can pick them on the next step."
        onImport={importClients} />

      <ResponsiveTable rows={clients as Client[]} rowKey={(r) => r.id!} empty={isLoading ? "Loading…" : "No clients yet."}
        columns={[
          { key: "name", header: "Name", cell: (r) => <div><div className="font-medium">{r.name}</div><div className="text-xs text-muted-foreground">{r.contact_person ?? "—"}</div></div> },
          { key: "type", header: "Type", cell: (r) => r.client_type ?? "—" },
          { key: "gstin", header: "GSTIN", cell: (r) => <span className="font-mono text-xs">{r.gstin ?? "—"}</span>, hideOnMobile: true },
          { key: "phone", header: "Contact", cell: (r) => <div className="text-xs"><div>{r.phone ?? "—"}</div><div className="text-muted-foreground">{r.email ?? ""}</div></div>, hideOnMobile: true },
          { key: "actions", header: "", cell: (r) => <div className="flex gap-1 justify-end">
            {isAdmin && <Button size="sm" variant="ghost" title="Create client portal login" onClick={() => setLoginFor(r)}><KeyRound className="h-4 w-4" /></Button>}
            <Button size="sm" variant="ghost" onClick={() => setIntOpen(r)}><MessageSquarePlus className="h-4 w-4" /></Button>
            <Button size="sm" variant="ghost" onClick={() => { setEdit(r); setOpen(true); }}><Pencil className="h-4 w-4" /></Button>
          </div> },
        ]} />

      <ClientLoginDrawer client={loginFor ? { id: loginFor.id!, name: loginFor.name, email: loginFor.email, contact_person: loginFor.contact_person, phone: loginFor.phone } : null} open={!!loginFor} onOpenChange={(o) => !o && setLoginFor(null)} />

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>{edit.id ? "Edit client" : "New client"}</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <Field label="Name *"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Type"><Input value={edit.client_type ?? ""} onChange={(e) => setEdit({ ...edit, client_type: e.target.value })} placeholder="Govt / PSU / Private" /></Field>
              <Field label="GSTIN"><Input value={edit.gstin ?? ""} onChange={(e) => setEdit({ ...edit, gstin: e.target.value })} /></Field>
              <Field label="Contact person"><Input value={edit.contact_person ?? ""} onChange={(e) => setEdit({ ...edit, contact_person: e.target.value })} /></Field>
              <Field label="Phone"><Input value={edit.phone ?? ""} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
              <Field label="Email"><Input value={edit.email ?? ""} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></Field>
            </div>
            <Field label="Address"><Textarea rows={2} value={edit.address ?? ""} onChange={(e) => setEdit({ ...edit, address: e.target.value })} /></Field>
            <Field label="Notes"><Textarea rows={2} value={edit.notes ?? ""} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></Field>
          </DrawerBody>
          <DrawerFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={() => save.mutate(edit)} disabled={save.isPending}>Save</Button></DrawerFooter>
        </DrawerContent>
      </Drawer>

      <Drawer open={!!intOpen} onOpenChange={(o) => !o && setIntOpen(null)}>
        <DrawerContent size="lg">
          <DrawerHeader><DrawerTitle>{intOpen?.name} — interactions</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div className="grid grid-cols-12 gap-2">
              <select className="col-span-3 h-9 rounded-md border bg-background px-2 text-sm" value={intChan} onChange={(e) => setIntChan(e.target.value)}>
                <option value="call">Call</option><option value="email">Email</option><option value="meeting">Meeting</option><option value="site_visit">Site visit</option>
              </select>
              <Input className="col-span-7" placeholder="Quick note…" value={intText} onChange={(e) => setIntText(e.target.value)} />
              <Button className="col-span-2" onClick={() => addInt.mutate()} disabled={addInt.isPending}>Log</Button>
            </div>
            <div className="border rounded-md divide-y">
              {(interactions as any[]).length === 0 && <p className="p-4 text-sm text-muted-foreground text-center">No interactions yet.</p>}
              {(interactions as any[]).map((i) => (
                <div key={i.id} className="p-3 text-sm">
                  <div className="flex items-center justify-between"><span className="font-medium capitalize">{i.channel}</span><span className="text-xs text-muted-foreground">{new Date(i.occurred_at).toLocaleString("en-IN")}</span></div>
                  <p className="text-muted-foreground mt-1">{i.summary}</p>
                </div>
              ))}
            </div>
          </DrawerBody>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
function Field({ label, children }: any) { return <div className="space-y-1.5"><Label>{label}</Label>{children}</div>; }
