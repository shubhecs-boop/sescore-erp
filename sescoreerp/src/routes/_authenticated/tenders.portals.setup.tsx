import { createFileRoute, Link } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/detail-drawer";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ArrowLeft, Plus, Pencil, Save, Loader2, Clock, Bot, ExternalLink, Trash2, Play, History, Zap } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { scrapePortal, scrapeAllPortals } from "@/lib/tenders.functions";

export const Route = createFileRoute("/_authenticated/tenders/portals/setup")({
  component: withRoleGate("/tenders/portals/setup", PortalSetupPage),
});

const CRON_PRESETS = [
  { label: "Every hour", value: "0 * * * *" },
  { label: "Every 3 hours", value: "0 */3 * * *" },
  { label: "Every 6 hours", value: "0 */6 * * *" },
  { label: "Twice daily (3 AM & 3 PM)", value: "0 3,15 * * *" },
  { label: "Daily 3 AM (default)", value: "0 3 * * *" },
  { label: "Weekdays 9 AM", value: "0 9 * * 1-5" },
  { label: "Custom", value: "custom" },
];

interface Portal {
  id?: string;
  name: string;
  slug: string;
  base_url: string;
  search_url: string | null;
  login_url: string | null;
  login_required: boolean;
  is_active: boolean;
  scrape_engine: string;
  keywords: string[];
  categories: string[];
  notes: string | null;
  username: string | null;
  last_scraped_at?: string | null;
  last_scrape_status?: string | null;
  cron_minutes?: number;
  next_scrape_at?: string | null;
}

const EMPTY: Portal = {
  name: "", slug: "", base_url: "", search_url: "", login_url: "",
  login_required: false, is_active: true, scrape_engine: "firecrawl",
  keywords: [], categories: [], notes: "", username: "", cron_minutes: 1440,
};

function PortalSetupPage() {
  const [portals, setPortals] = useState<Portal[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Portal | null>(null);
  const [saving, setSaving] = useState(false);
  const [scrapingId, setScrapingId] = useState<string | null>(null);
  const [scrapingAll, setScrapingAll] = useState(false);
  const scrapeFn = useServerFn(scrapePortal);
  const scrapeAllFn = useServerFn(scrapeAllPortals);

  const [cron, setCron] = useState("0 3 * * *");
  const [cronEnabled, setCronEnabled] = useState(true);
  const [cronPreset, setCronPreset] = useState("0 3 * * *");
  const [savingCron, setSavingCron] = useState(false);
  const [cronUpdatedAt, setCronUpdatedAt] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    const [{ data: p }, { data: s }] = await Promise.all([
      supabase.from("tender_portals").select("*").order("name"),
      supabase.from("tender_scrape_settings").select("*").eq("id", "global").single(),
    ]);
    setPortals((p ?? []) as Portal[]);
    if (s) {
      setCron(s.cron_schedule);
      setCronEnabled(s.enabled);
      setCronUpdatedAt(s.updated_at);
      const preset = CRON_PRESETS.find((c) => c.value === s.cron_schedule);
      setCronPreset(preset?.value ?? "custom");
    }
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  function openEdit(p: Portal | null) {
    setEditing(p ? { ...p, keywords: p.keywords ?? [], categories: p.categories ?? [] } : { ...EMPTY });
  }

  async function save() {
    if (!editing) return;
    if (!editing.name.trim() || !editing.slug.trim() || !editing.base_url.trim()) {
      toast.error("Name, slug and base URL are required");
      return;
    }
    setSaving(true);
    const payload = {
      name: editing.name.trim(),
      slug: editing.slug.trim().toLowerCase(),
      base_url: editing.base_url.trim(),
      search_url: editing.search_url?.trim() || null,
      login_url: editing.login_url?.trim() || null,
      login_required: editing.login_required,
      is_active: editing.is_active,
      scrape_engine: editing.scrape_engine,
      keywords: editing.keywords,
      categories: editing.categories,
      notes: editing.notes?.trim() || null,
      username: editing.username?.trim() || null,
      cron_minutes: Number(editing.cron_minutes) > 0 ? Number(editing.cron_minutes) : 1440,
    };
    const { error } = editing.id
      ? await supabase.from("tender_portals").update(payload).eq("id", editing.id)
      : await supabase.from("tender_portals").insert(payload);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(`Portal ${editing.id ? "updated" : "added"}`);
    setEditing(null);
    load();
  }

  async function remove(id: string, name: string) {
    if (!confirm(`Delete portal "${name}"? Linked tenders are kept.`)) return;
    const { error } = await supabase.from("tender_portals").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Portal removed");
    load();
  }

  async function toggleActive(p: Portal) {
    await supabase.from("tender_portals").update({ is_active: !p.is_active }).eq("id", p.id!);
    load();
  }

  async function scrapeNow(p: Portal) {
    if (!p.id) return;
    setScrapingId(p.id);
    try {
      const r: any = await scrapeFn({ data: { portal_id: p.id } });
      if (r?.ok) toast.success(`${p.name}: ${r.new}/${r.found} new tenders`);
      else toast.error(`${p.name}: ${r?.error ?? "scrape failed"}`);
    } catch (e: any) {
      toast.error(e.message ?? "Scrape failed");
    } finally {
      setScrapingId(null);
      load();
    }
  }

  async function saveCron() {
    setSavingCron(true);
    const { data, error } = await supabase.rpc("set_tender_scrape_cron", { _schedule: cron, _enabled: cronEnabled });
    setSavingCron(false);
    if (error) return toast.error(error.message);
    toast.success(cronEnabled ? `Schedule active (${data})` : "Schedule disabled");
    load();
  }

  async function runAllNow() {
    setScrapingAll(true);
    try {
      const r: any = await scrapeAllFn({});
      const totalNew = (r.results ?? []).reduce((s: number, x: any) => s + (x.new ?? 0), 0);
      const totalFound = (r.results ?? []).reduce((s: number, x: any) => s + (x.found ?? 0), 0);
      const errors = (r.results ?? []).filter((x: any) => !x.ok).length;
      toast.success(`Scraped ${r.results?.length ?? 0} portals: ${totalNew} new / ${totalFound} found${errors ? ` (${errors} errors)` : ""}`);
    } catch (e: any) {
      toast.error(e.message ?? "Background scrape failed");
    } finally {
      setScrapingAll(false);
      load();
    }
  }

  const activeCount = useMemo(() => portals.filter((p) => p.is_active).length, [portals]);

  return (
    <div className="p-6 space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link to="/tenders/portals"><ArrowLeft className="h-4 w-4 mr-1" /> Back to Portals</Link>
      </Button>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2"><Bot className="h-7 w-7 text-primary" /> Portal Setup</h1>
          <p className="text-muted-foreground">Configure URLs, login pages, search keywords and the scrape schedule.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={runAllNow} disabled={scrapingAll || !activeCount} variant="default">
            {scrapingAll ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Zap className="h-4 w-4 mr-1" />}
            Run all now ({activeCount})
          </Button>
          <Button onClick={() => openEdit(null)} variant="secondary"><Plus className="h-4 w-4 mr-1" /> Add portal</Button>
          <Button variant="outline" asChild>
            <Link to="/tenders/scrape-history"><History className="h-4 w-4 mr-1" /> Scrape history</Link>
          </Button>
        </div>
      </div>

      {/* Cron schedule card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Clock className="h-5 w-5" /> Scrape Schedule</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <Label>Frequency</Label>
              <Select
                value={cronPreset}
                onValueChange={(v) => {
                  setCronPreset(v);
                  if (v !== "custom") setCron(v);
                }}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CRON_PRESETS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Cron expression</Label>
              <Input
                value={cron}
                onChange={(e) => { setCron(e.target.value); setCronPreset("custom"); }}
                className="font-mono"
                placeholder="m h dom mon dow"
              />
            </div>
            <div className="flex items-end gap-3">
              <div className="flex items-center gap-2">
                <Switch checked={cronEnabled} onCheckedChange={setCronEnabled} id="cron-enabled" />
                <Label htmlFor="cron-enabled" className="cursor-pointer">Enabled</Label>
              </div>
              <Button onClick={saveCron} disabled={savingCron} className="ml-auto">
                {savingCron ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />}
                Save schedule
              </Button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Calls <code>/api/public/hooks/scrape-tenders</code> on the schedule. {cronUpdatedAt && <>Last updated {new Date(cronUpdatedAt).toLocaleString()}.</>}
          </p>
        </CardContent>
      </Card>

      {/* Portals table */}
      <Card>
        <CardHeader>
          <CardTitle>Tender Portals ({portals.length}, {activeCount} active)</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Portal</TableHead>
                  <TableHead>URLs</TableHead>
                  <TableHead>Keywords</TableHead>
                  <TableHead>Login</TableHead>
                  <TableHead>Engine</TableHead>
                  <TableHead>Active</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {portals.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>
                      <div className="font-medium">{p.name}</div>
                      <div className="text-xs text-muted-foreground font-mono">{p.slug}</div>
                    </TableCell>
                    <TableCell className="text-xs space-y-0.5 max-w-[260px]">
                      <a href={p.base_url} target="_blank" rel="noreferrer" className="text-primary hover:underline flex items-center gap-1 truncate">
                        <ExternalLink className="h-3 w-3 shrink-0" /> {p.base_url}
                      </a>
                      {p.search_url && (
                        <div className="text-muted-foreground truncate">🔍 {p.search_url}</div>
                      )}
                      {p.login_url && (
                        <div className="text-muted-foreground truncate">🔑 {p.login_url}</div>
                      )}
                    </TableCell>
                    <TableCell className="max-w-[220px]">
                      <div className="flex flex-wrap gap-1">
                        {(p.keywords ?? []).slice(0, 4).map((k) => <Badge key={k} variant="secondary" className="text-xs">{k}</Badge>)}
                        {(p.keywords ?? []).length > 4 && <Badge variant="outline" className="text-xs">+{p.keywords.length - 4}</Badge>}
                        {!(p.keywords ?? []).length && <span className="text-xs text-muted-foreground">—</span>}
                      </div>
                    </TableCell>
                    <TableCell>
                      {p.login_required ? <Badge>Required</Badge> : <Badge variant="outline">Public</Badge>}
                    </TableCell>
                    <TableCell className="text-xs uppercase">{p.scrape_engine}</TableCell>
                    <TableCell>
                      <Switch checked={p.is_active} onCheckedChange={() => toggleActive(p)} />
                    </TableCell>
                    <TableCell className="text-right space-x-1">
                      <Button size="sm" variant="outline" onClick={() => scrapeNow(p)} disabled={scrapingId === p.id}>
                        {scrapingId === p.id ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <Play className="h-3 w-3 mr-1" />}
                        Scrape now
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => openEdit(p)}>
                        <Pencil className="h-3 w-3" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => remove(p.id!, p.name)}>
                        <Trash2 className="h-3 w-3 text-destructive" />
                      </Button>
                      {p.last_scraped_at && (
                        <div className="text-[10px] text-muted-foreground mt-1">
                          {p.last_scrape_status === "success" ? "✓" : p.last_scrape_status === "error" ? "✕" : "•"} {new Date(p.last_scraped_at).toLocaleString()}
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {!portals.length && (
                  <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">No portals configured. Add your first one.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Edit dialog */}
      <Drawer open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DrawerContent size="xl">
          <DrawerHeader>
            <DrawerTitle>{editing?.id ? "Edit portal" : "Add portal"}</DrawerTitle>
          </DrawerHeader>
          {editing && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <Label>Name *</Label>
                <Input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
              </div>
              <div>
                <Label>Slug *</Label>
                <Input
                  value={editing.slug}
                  onChange={(e) => setEditing({ ...editing, slug: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, "") })}
                  placeholder="gem, cppp, ireps…"
                />
              </div>
              <div className="md:col-span-2">
                <Label>Base URL *</Label>
                <Input value={editing.base_url} onChange={(e) => setEditing({ ...editing, base_url: e.target.value })} placeholder="https://…" />
              </div>
              <div className="md:col-span-2">
                <Label>Search / Listing URL</Label>
                <Input value={editing.search_url ?? ""} onChange={(e) => setEditing({ ...editing, search_url: e.target.value })} placeholder="https://…/all-tenders" />
              </div>
              <div className="md:col-span-2">
                <Label>Login URL</Label>
                <Input value={editing.login_url ?? ""} onChange={(e) => setEditing({ ...editing, login_url: e.target.value })} placeholder="https://…/login" />
              </div>
              <div>
                <Label>Username (optional)</Label>
                <Input value={editing.username ?? ""} onChange={(e) => setEditing({ ...editing, username: e.target.value })} placeholder="bidder ID / email" />
              </div>
              <div>
                <Label>Scrape Engine</Label>
                <Select value={editing.scrape_engine} onValueChange={(v) => setEditing({ ...editing, scrape_engine: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="firecrawl">Firecrawl</SelectItem>
                    <SelectItem value="playwright">Playwright (future)</SelectItem>
                    <SelectItem value="manual">Manual only</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="md:col-span-2">
                <Label>Keywords (comma-separated)</Label>
                <Input
                  value={(editing.keywords ?? []).join(", ")}
                  onChange={(e) => setEditing({ ...editing, keywords: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })}
                  placeholder="electrical, HVAC, fire safety, solar…"
                />
                <p className="text-xs text-muted-foreground mt-1">AI matches tenders containing any of these terms.</p>
              </div>
              <div className="md:col-span-2">
                <Label>Categories (comma-separated)</Label>
                <Input
                  value={(editing.categories ?? []).join(", ")}
                  onChange={(e) => setEditing({ ...editing, categories: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })}
                  placeholder="works, services, goods"
                />
              </div>
              <div className="md:col-span-2">
                <Label>Notes</Label>
                <Textarea value={editing.notes ?? ""} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} rows={2} />
              </div>
              <div className="flex items-center gap-2">
                <Switch checked={editing.login_required} onCheckedChange={(v) => setEditing({ ...editing, login_required: v })} id="lr" />
                <Label htmlFor="lr" className="cursor-pointer">Login required</Label>
              </div>
              <div className="flex items-center gap-2">
                <Switch checked={editing.is_active} onCheckedChange={(v) => setEditing({ ...editing, is_active: v })} id="ia" />
                <Label htmlFor="ia" className="cursor-pointer">Active</Label>
              </div>
              <div className="md:col-span-2">
                <Label>Re-scrape every</Label>
                <select
                  className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                  value={String(editing.cron_minutes ?? 1440)}
                  onChange={(e) => setEditing({ ...editing, cron_minutes: Number(e.target.value) })}
                >
                  <option value="60">Hourly</option>
                  <option value="180">Every 3 hours</option>
                  <option value="360">Every 6 hours</option>
                  <option value="720">Every 12 hours</option>
                  <option value="1440">Daily</option>
                  <option value="4320">Every 3 days</option>
                  <option value="10080">Weekly</option>
                </select>
                <p className="text-xs text-muted-foreground mt-1">
                  A background poller runs every 15 minutes and scrapes only the portals whose cadence is due.
                </p>
              </div>
            </div>
          )}
          <DrawerFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />}
              Save portal
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
