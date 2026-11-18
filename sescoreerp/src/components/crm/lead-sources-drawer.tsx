import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerTitle } from "@/components/detail-drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Copy, Plus, Trash2, Send, ChevronDown, ChevronRight, Loader2, AlertTriangle, Radio } from "lucide-react";
import { toast } from "sonner";
import { INTAKE_SOURCES, type IntakeSource } from "@/lib/lead-intake";

const db = supabase as any;

export function intakeUrl(token: string) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/api/public/hooks/lead-intake/${token}`;
}

function copy(text: string, what = "URL") {
  navigator.clipboard.writeText(text).then(() => toast.success(`${what} copied`), () => toast.error("Couldn't copy"));
}

/** Connect lead portals (website, IndiaMART, JustDial, Facebook / Instagram, LinkedIn, Zapier) to the CRM. */
export function LeadSourcesDrawer({ open, onOpenChange, leadTypes }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  leadTypes: readonly { key: string; label: string }[];
}) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [form, setForm] = useState<{ source: IntakeSource; label: string; lead_type: string; owner: string }>({ source: "website", label: "", lead_type: "client", owner: "" });
  const [expanded, setExpanded] = useState<string | null>(null);

  const { data: sources = [], isLoading } = useQuery({
    queryKey: ["lead-intake-sources"], enabled: open,
    queryFn: async () => {
      const { data, error } = await db.from("lead_intake_sources").select("*").order("created_at");
      if (error) throw error;
      return data ?? [];
    },
  });
  const { data: people = [] } = useQuery({
    queryKey: ["lead-owner-options"], enabled: open,
    queryFn: async () => (await supabase.from("profiles").select("id,full_name").order("full_name")).data ?? [],
  });

  const add = useMutation({
    mutationFn: async () => {
      const def = INTAKE_SOURCES.find((s) => s.key === form.source)!;
      const { data, error } = await db.from("lead_intake_sources").insert({
        source: form.source, label: form.label.trim() || def.label, lead_type: form.lead_type, owner: form.owner || user?.id || null,
      }).select("id").single();
      if (error) throw error;
      return data.id as string;
    },
    onSuccess: (id) => { toast.success("Lead source created. Copy its URL into the portal."); setExpanded(id); setForm({ ...form, label: "" }); qc.invalidateQueries({ queryKey: ["lead-intake-sources"] }); },
    onError: (e: any) => toast.error(e.message),
  });
  const update = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Record<string, unknown> }) => {
      const { error } = await db.from("lead_intake_sources").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["lead-intake-sources"] }),
    onError: (e: any) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db.from("lead_intake_sources").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Lead source removed. Its URL no longer accepts leads."); qc.invalidateQueries({ queryKey: ["lead-intake-sources"] }); },
    onError: (e: any) => toast.error(e.message),
  });
  const [testing, setTesting] = useState<string | null>(null);
  async function sendTest(s: any) {
    setTesting(s.id);
    try {
      const res = await fetch(intakeUrl(s.token), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lead_id: `test-${Date.now()}`, name: "Test Lead (delete me)", phone: "9000000000", email: "test@example.com", company: "Test Company", message: `Test lead from ${s.label}` }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.ok) throw new Error(body.error ?? body.errors?.[0] ?? `HTTP ${res.status}`);
      toast.success("Test lead received. It's in the New column of the pipeline.");
      qc.invalidateQueries({ queryKey: ["leads"] }); qc.invalidateQueries({ queryKey: ["lead-intake-sources"] });
    } catch (e: any) { toast.error(`Test failed: ${e.message}`); }
    finally { setTesting(null); }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent size="xl">
        <DrawerHeader><DrawerTitle>Lead sources</DrawerTitle></DrawerHeader>
        <DrawerBody className="space-y-5">
          <p className="text-sm text-muted-foreground">
            Each source gets a private URL. Paste it into the portal (IndiaMART, JustDial, Meta, Zapier…) or your landing page,
            and every new enquiry lands in the <b>New</b> column automatically. Repeated deliveries of the same lead are ignored.
          </p>

          <div className="rounded-lg border p-3 space-y-3">
            <Label className="block">Add a source</Label>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground">Where leads come from</span>
                <select className="w-full h-9 rounded-md border bg-background px-2 text-sm" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value as IntakeSource })}>
                  {INTAKE_SOURCES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground">Name (shown on each lead)</span>
                <Input placeholder={INTAKE_SOURCES.find((s) => s.key === form.source)?.label} value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
              </div>
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground">Lead category</span>
                <select className="w-full h-9 rounded-md border bg-background px-2 text-sm" value={form.lead_type} onChange={(e) => setForm({ ...form, lead_type: e.target.value })}>
                  {leadTypes.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground">Assign new leads to (gets a notification)</span>
                <select className="w-full h-9 rounded-md border bg-background px-2 text-sm" value={form.owner || user?.id || ""} onChange={(e) => setForm({ ...form, owner: e.target.value })}>
                  {(people as any[]).map((p) => <option key={p.id} value={p.id}>{p.full_name ?? p.id.slice(0, 8)}</option>)}
                </select>
              </div>
            </div>
            <Button onClick={() => add.mutate()} disabled={add.isPending}>
              {add.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Plus className="h-4 w-4 mr-2" />}Create source URL
            </Button>
          </div>

          <div className="space-y-2">
            {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
            {!isLoading && !(sources as any[]).length && <p className="text-sm text-muted-foreground">No sources yet. Add one above.</p>}
            {(sources as any[]).map((s) => {
              const def = INTAKE_SOURCES.find((d) => d.key === s.source);
              const url = intakeUrl(s.token);
              const isOpen = expanded === s.id;
              return (
                <div key={s.id} className="rounded-lg border">
                  <div className="flex flex-wrap items-center gap-2 p-3">
                    <button className="flex items-center gap-1.5 font-medium text-sm min-w-0" onClick={() => setExpanded(isOpen ? null : s.id)}>
                      {isOpen ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
                      <Radio className={`h-3.5 w-3.5 shrink-0 ${s.is_active ? "text-emerald-600" : "text-muted-foreground"}`} />
                      <span className="truncate">{s.label}</span>
                    </button>
                    <Badge variant="outline" className="text-[10px]">{def?.label ?? s.source}</Badge>
                    <span className="text-xs text-muted-foreground">
                      {s.lead_count} lead{s.lead_count === 1 ? "" : "s"}{s.last_received_at ? ` · last ${new Date(s.last_received_at).toLocaleString("en-IN")}` : " · nothing received yet"}
                    </span>
                    <div className="ml-auto flex items-center gap-2">
                      <Switch checked={s.is_active} onCheckedChange={(v) => update.mutate({ id: s.id, patch: { is_active: v } })} aria-label="Active" />
                      <Button size="sm" variant="outline" onClick={() => sendTest(s)} disabled={!s.is_active || testing === s.id}>
                        {testing === s.id ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Send className="h-3.5 w-3.5 mr-1" />}Test
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => { if (confirm(`Remove "${s.label}"? Its URL will stop accepting leads.`)) remove.mutate(s.id); }}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 px-3 pb-3">
                    <Input readOnly value={url} className="font-mono text-xs h-8" onFocus={(e) => e.target.select()} />
                    <Button size="sm" variant="outline" onClick={() => copy(url)}><Copy className="h-3.5 w-3.5 mr-1" />Copy URL</Button>
                  </div>
                  {s.last_error && (
                    <div className="mx-3 mb-3 flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-2 text-xs">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />Last delivery problem: {s.last_error}
                    </div>
                  )}
                  {isOpen && <div className="border-t bg-muted/20 p-3 text-sm space-y-2"><SetupSteps source={s.source} url={url} token={s.token} /></div>}
                </div>
              );
            })}
          </div>
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  );
}

function Code({ children }: { children: string }) {
  return (
    <div className="relative">
      <pre className="rounded-md border bg-background p-2 pr-16 text-[11px] leading-relaxed overflow-x-auto whitespace-pre">{children}</pre>
      <Button size="sm" variant="ghost" className="absolute top-1 right-1 h-7" onClick={() => copy(children, "Code")}><Copy className="h-3.5 w-3.5" /></Button>
    </div>
  );
}

function SetupSteps({ source, url, token }: { source: IntakeSource; url: string; token: string }) {
  const fields = "name, phone, email, company, message (optional: source, lead_type, est_value, lead_id)";
  switch (source) {
    case "website":
      return (<>
        <p>Give your landing-page form the id <code>lead-form</code> and add this script. Field names: {fields}.</p>
        <Code>{`<form id="lead-form">
  <input name="name" placeholder="Your name" required>
  <input name="phone" placeholder="Mobile" required>
  <input name="email" type="email" placeholder="Email">
  <input name="company" placeholder="Company">
  <textarea name="message" placeholder="Requirement"></textarea>
  <button>Get a quote</button>
</form>
<script>
document.getElementById("lead-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  await fetch("${url}", { method: "POST", body: new URLSearchParams(new FormData(e.target)) });
  e.target.innerHTML = "<p>Thank you! Our team will call you shortly.</p>";
});
</script>`}</Code>
        <p className="text-xs text-muted-foreground">Works on any site builder that allows custom HTML (WordPress, Wix, Webflow, Google Sites embed). UTM tags like utm_campaign are saved in the lead notes if sent as fields.</p>
      </>);
    case "indiamart":
      return (<ol className="list-decimal pl-5 space-y-1">
        <li>Open IndiaMART Seller panel → <b>Lead Manager</b> → settings → <b>CRM Integration</b>.</li>
        <li>Choose <b>Push API</b> (also called "Lead push to CRM") and paste the URL above. Save.</li>
        <li>New enquiries, buy-leads and PNS calls arrive here with the buyer's name, mobile, email, company, city and product.</li>
        <li>If you don't see the option, ask your IndiaMART account manager to enable "CRM Push API" for this URL.</li>
      </ol>);
    case "justdial":
      return (<ol className="list-decimal pl-5 space-y-1">
        <li>Email the URL above to your JustDial account manager and ask them to enable <b>lead push / lead API</b> to it.</li>
        <li>JustDial sends each lead (name, mobile, email, category, city, area). The URL answers <code>RECEIVED</code> as they expect.</li>
        <li>Use <b>Test</b> above to confirm the URL works before sharing it.</li>
      </ol>);
    case "meta":
      return (<ol className="list-decimal pl-5 space-y-1">
        <li>In <b>developers.facebook.com</b> create a Business app and add the <b>Webhooks</b> product.</li>
        <li>Pick <b>Page</b>, subscribe to the <b>leadgen</b> field. Callback URL = the URL above. Verify token = <code className="break-all">{token}</code></li>
        <li>Create a Page access token with <code>leads_retrieval</code>, <code>pages_show_list</code> and <code>pages_manage_metadata</code>. Your developer adds it in Vercel as <code>META_PAGE_ACCESS_TOKEN</code> (and the app secret as <code>META_APP_SECRET</code>).</li>
        <li>Connect the app to your Page: Graph API Explorer → <code>POST /&lt;page-id&gt;/subscribed_apps?subscribed_fields=leadgen</code>.</li>
        <li>Instagram lead ads use the same Page forms, so they arrive here too, labelled "Instagram Lead Ad".</li>
        <li>No developer? Use a <b>Zapier / Make</b> source instead with "Facebook Lead Ads → New Lead".</li>
      </ol>);
    case "linkedin":
    case "zapier":
      return (<ol className="list-decimal pl-5 space-y-1">
        <li>In Zapier (or Make / Pabbly) create a Zap with trigger <b>{source === "linkedin" ? "LinkedIn Lead Gen Forms → New Form Response" : "your app → New lead"}</b>.</li>
        <li>Action: <b>Webhooks by Zapier → POST</b>. URL = the URL above. Payload type = JSON.</li>
        <li>Map the fields: {fields}. Set <code>source</code> to the platform name (e.g. "LinkedIn", "Facebook", "Google Ads") so it's shown on the lead.</li>
        <li>Turn the Zap on and send a test. It appears in the New column.</li>
      </ol>);
    default:
      return (<>
        <p>Any portal or tool that can call a webhook can POST JSON or form data to the URL above. Field names: {fields}.</p>
        <Code>{`curl -X POST "${url}" \\
  -H "Content-Type: application/json" \\
  -d '{"name":"Ramesh Shah","phone":"9876543210","email":"ramesh@abc.in","company":"ABC Infra","message":"Need CCTV for factory","source":"TradeIndia"}'`}</Code>
      </>);
  }
}
