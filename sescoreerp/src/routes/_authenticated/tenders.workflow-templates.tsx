import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Plus, Trash2, Pencil, Copy, Star, StarOff, GripVertical, Loader2, Settings2 } from "lucide-react";
import { toast } from "sonner";
import {
  DEFAULT_BID_FORM, DEFAULT_COSTING, DEFAULT_STEPS, TEMPLATE_ROLES, slugKey,
  type BidFormField, type CostingRowTemplate, type TemplateStep, type BidFieldType,
} from "@/lib/tender-templates";

export const Route = createFileRoute("/_authenticated/tenders/workflow-templates")({
  head: () => ({
    meta: [
      { title: "Tender Templates — SESCORE ERP" },
      { name: "description", content: "Per-category tender templates: bid form fields, costing sheet rows and deadline escalations." },
      { property: "og:title", content: "Tender Templates — SESCORE ERP" },
      { property: "og:description", content: "Per-category tender templates: bid form, costing sheet and deadline escalations." },
    ],
  }),
  component: TemplatesPage,
});

type Template = {
  id: string;
  name: string;
  tender_type: string | null;
  category: string | null;
  is_default: boolean;
  is_active: boolean;
  description: string | null;
  bid_form_schema: BidFormField[];
  costing_template: CostingRowTemplate[];
};

const FIELD_TYPES: BidFieldType[] = ["text", "textarea", "number", "currency", "date", "select", "checkbox"];
const GROUPS: CostingRowTemplate["group"][] = ["direct", "indirect", "statutory", "margin"];

const blank = (): Template => ({
  id: "", name: "", tender_type: null, category: null, is_default: false, is_active: true,
  description: null, bid_form_schema: DEFAULT_BID_FORM, costing_template: DEFAULT_COSTING,
});

function TemplatesPage() {
  const [rows, setRows] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Template | null>(null);
  const [steps, setSteps] = useState<TemplateStep[]>([]);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    const { data } = await supabase
      .from("tender_workflow_templates")
      .select("*")
      .order("is_default", { ascending: false })
      .order("name");
    setRows((data ?? []).map((t: any) => ({
      ...t,
      bid_form_schema: Array.isArray(t.bid_form_schema) ? t.bid_form_schema : [],
      costing_template: Array.isArray(t.costing_template) ? t.costing_template : [],
    })) as Template[]);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function openEditor(t: Template | null) {
    if (t) {
      setEditing({
        ...t,
        bid_form_schema: t.bid_form_schema.length ? t.bid_form_schema : DEFAULT_BID_FORM,
        costing_template: t.costing_template.length ? t.costing_template : DEFAULT_COSTING,
      });
      const { data } = await supabase
        .from("tender_workflow_template_steps").select("*").eq("template_id", t.id).order("seq");
      setSteps((data ?? []) as TemplateStep[]);
    } else {
      setEditing(blank());
      setSteps(DEFAULT_STEPS.map((s) => ({ ...s })));
    }
    setOpen(true);
  }

  async function save() {
    if (!editing || !editing.name.trim()) return toast.error("Name required");
    if (steps.length === 0) return toast.error("Add at least one step");
    setSaving(true);
    try {
      const { data: userRes } = await supabase.auth.getUser();
      const uid = userRes.user?.id ?? "";
      const payload = {
        name: editing.name.trim(),
        tender_type: editing.tender_type || editing.category || null,
        category: editing.category || editing.tender_type || null,
        is_default: editing.is_default,
        is_active: editing.is_active,
        description: editing.description || null,
        bid_form_schema: editing.bid_form_schema as any,
        costing_template: editing.costing_template as any,
      };
      let templateId = editing.id;
      if (!templateId) {
        const { data: prof } = uid ? await supabase.from("profiles").select("company_id").eq("id", uid).maybeSingle() : { data: null };
        const { data, error } = await supabase.from("tender_workflow_templates")
          .insert({ ...payload, company_id: prof?.company_id ?? null }).select().single();
        if (error) throw error;
        templateId = data.id;
      } else {
        const { error } = await supabase.from("tender_workflow_templates").update(payload).eq("id", templateId);
        if (error) throw error;
        await supabase.from("tender_workflow_template_steps").delete().eq("template_id", templateId);
      }
      if (editing.is_default && templateId) {
        const ttype = payload.tender_type;
        let q = supabase.from("tender_workflow_templates").update({ is_default: false }).neq("id", templateId);
        q = ttype ? q.eq("tender_type", ttype) : q.is("tender_type", null);
        await q;
      }

      const stepRows = steps.map((s, i) => ({
        template_id: templateId!,
        seq: i + 1,
        name: s.name,
        role: s.role,
        sla_hours: s.sla_hours,
        requires_approval: s.requires_approval,
        approver_role: s.approver_role,
        description: s.description,
        escalate_after_hours: s.escalate_after_hours,
        escalate_to_role: s.escalate_to_role,
      }));
      const { error: sErr } = await supabase.from("tender_workflow_template_steps").insert(stepRows);
      if (sErr) throw sErr;

      toast.success("Template saved");
      setOpen(false);
      load();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(t: Template) {
    if (!confirm(`Delete template "${t.name}"? Tenders already created keep their steps.`)) return;
    const { error } = await supabase.from("tender_workflow_templates").delete().eq("id", t.id);
    if (error) return toast.error(error.message);
    toast.success("Deleted");
    load();
  }

  async function clone(t: Template) {
    const { data: s } = await supabase.from("tender_workflow_template_steps").select("*").eq("template_id", t.id).order("seq");
    const uid = (await supabase.auth.getUser()).data.user?.id ?? "";
    const { data: prof } = uid ? await supabase.from("profiles").select("company_id").eq("id", uid).maybeSingle() : { data: null };
    const { data: created, error } = await supabase.from("tender_workflow_templates").insert({
      name: `${t.name} (copy)`, tender_type: t.tender_type, category: t.category, is_default: false,
      is_active: t.is_active, description: t.description, company_id: prof?.company_id ?? null,
      bid_form_schema: t.bid_form_schema as any, costing_template: t.costing_template as any,
    }).select().single();
    if (error || !created) return toast.error(error?.message ?? "Clone failed");
    if (s?.length) {
      await supabase.from("tender_workflow_template_steps").insert(
        s.map((x: any) => ({
          template_id: created.id, seq: x.seq, name: x.name, role: x.role,
          sla_hours: x.sla_hours, requires_approval: x.requires_approval,
          approver_role: x.approver_role, description: x.description,
          escalate_after_hours: x.escalate_after_hours, escalate_to_role: x.escalate_to_role,
        })),
      );
    }
    toast.success("Cloned");
    load();
  }

  async function toggleDefault(t: Template) {
    if (t.is_default) {
      await supabase.from("tender_workflow_templates").update({ is_default: false }).eq("id", t.id);
    } else {
      let q = supabase.from("tender_workflow_templates").update({ is_default: false });
      q = t.tender_type ? q.eq("tender_type", t.tender_type) : q.is("tender_type", null);
      await q;
      await supabase.from("tender_workflow_templates").update({ is_default: true }).eq("id", t.id);
    }
    load();
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 sm:flex sm:flex-wrap sm:justify-between">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold">Tender Templates</h1>
          <p className="text-sm text-muted-foreground">
            One template per tender category — its own bid form, costing sheet and deadline escalations.
            New tenders pick up the default template for their category.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild><Link to="/admin/setup-wizard"><Settings2 className="h-4 w-4 mr-1" />Setup wizard</Link></Button>
          <Button onClick={() => openEditor(null)}><Plus className="h-4 w-4 mr-1" />New Template</Button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => <Card key={i} className="p-4"><div className="h-4 w-1/3 bg-muted rounded animate-pulse" /></Card>)}
        </div>
      ) : rows.length === 0 ? (
        <Card className="p-10 text-center text-muted-foreground">
          No templates yet. Run the setup wizard to create one per tender category, or add one manually.
        </Card>
      ) : (
        <div className="space-y-2">
          {rows.map((t) => (
            <Card key={t.id} className="p-4 flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="font-medium truncate">{t.name}</div>
                  {t.is_default && <Badge className="bg-emerald-600">Default</Badge>}
                  {!t.is_active && <Badge variant="outline">Inactive</Badge>}
                  {(t.category || t.tender_type) && <Badge variant="outline">{t.category || t.tender_type}</Badge>}
                </div>
                {t.description && <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{t.description}</p>}
                <p className="text-xs text-muted-foreground mt-1">
                  {t.bid_form_schema.length} bid-form fields · {t.costing_template.length} costing rows
                </p>
              </div>
              <div className="flex flex-wrap gap-1 shrink-0">
                <Button size="sm" variant="ghost" onClick={() => toggleDefault(t)} title={t.is_default ? "Unset default" : "Set default"}>
                  {t.is_default ? <StarOff className="h-4 w-4" /> : <Star className="h-4 w-4" />}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => clone(t)} title="Clone"><Copy className="h-4 w-4" /></Button>
                <Button size="sm" variant="ghost" onClick={() => openEditor(t)}><Pencil className="h-4 w-4" /></Button>
                <Button size="sm" variant="ghost" onClick={() => remove(t)} className="text-destructive"><Trash2 className="h-4 w-4" /></Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Edit template" : "New template"}</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="block"><div className="text-xs font-medium mb-1">Name *</div>
                  <Input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
                </label>
                <label className="block"><div className="text-xs font-medium mb-1">Category</div>
                  <Input placeholder="e.g. Solar EPC, Housekeeping, Software" value={editing.category ?? ""} onChange={(e) => setEditing({ ...editing, category: e.target.value })} />
                </label>
                <div className="sm:col-span-2"><label className="block"><div className="text-xs font-medium mb-1">Description</div>
                  <Textarea rows={2} value={editing.description ?? ""} onChange={(e) => setEditing({ ...editing, description: e.target.value })} />
                </label></div>
                <label className="flex items-center gap-2">
                  <Checkbox checked={editing.is_default} onCheckedChange={(v) => setEditing({ ...editing, is_default: !!v })} />
                  <span className="text-sm">Default for this category</span>
                </label>
                <label className="flex items-center gap-2">
                  <Checkbox checked={editing.is_active} onCheckedChange={(v) => setEditing({ ...editing, is_active: !!v })} />
                  <span className="text-sm">Active</span>
                </label>
              </div>

              <Tabs defaultValue="steps">
                <TabsList>
                  <TabsTrigger value="steps">Steps & SLA ({steps.length})</TabsTrigger>
                  <TabsTrigger value="bidform">Bid form ({editing.bid_form_schema.length})</TabsTrigger>
                  <TabsTrigger value="costing">Costing sheet ({editing.costing_template.length})</TabsTrigger>
                </TabsList>

                <TabsContent value="steps" className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-muted-foreground">
                      SLA hours set each step's deadline. When the deadline passes, the owner is notified and the escalation role is alerted.
                    </p>
                    <Button size="sm" variant="outline" onClick={() => setSteps([...steps, {
                      seq: steps.length + 1, name: "", role: "tender_manager", sla_hours: 24,
                      requires_approval: false, approver_role: null, description: null,
                      escalate_after_hours: 12, escalate_to_role: "director",
                    }])}>
                      <Plus className="h-3.5 w-3.5 mr-1" />Add step
                    </Button>
                  </div>
                  {steps.map((s, i) => (
                    <Card key={i} className="p-3">
                      <div className="flex items-start gap-2">
                        <GripVertical className="h-4 w-4 text-muted-foreground mt-2 shrink-0" />
                        <div className="text-xs text-muted-foreground pt-2 shrink-0 w-5">{i + 1}</div>
                        <div className="grid sm:grid-cols-7 gap-2 flex-1">
                          <Input className="sm:col-span-2" placeholder="Step name" value={s.name}
                            onChange={(e) => setSteps(steps.map((x, idx) => idx === i ? { ...x, name: e.target.value } : x))} />
                          <select className="h-9 rounded-md border bg-background px-2 text-sm" value={s.role ?? ""}
                            onChange={(e) => setSteps(steps.map((x, idx) => idx === i ? { ...x, role: e.target.value || null } : x))}>
                            <option value="">— Owner role —</option>
                            {TEMPLATE_ROLES.map((r) => <option key={r} value={r}>{r.replace(/_/g, " ")}</option>)}
                          </select>
                          <Input type="number" placeholder="SLA hrs" value={s.sla_hours}
                            onChange={(e) => setSteps(steps.map((x, idx) => idx === i ? { ...x, sla_hours: Number(e.target.value) || 0 } : x))} />
                          <Input type="number" placeholder="Escalate after hrs" value={s.escalate_after_hours ?? ""}
                            onChange={(e) => setSteps(steps.map((x, idx) => idx === i ? { ...x, escalate_after_hours: e.target.value === "" ? null : Number(e.target.value) } : x))} />
                          <select className="h-9 rounded-md border bg-background px-2 text-sm" value={s.escalate_to_role ?? ""}
                            onChange={(e) => setSteps(steps.map((x, idx) => idx === i ? { ...x, escalate_to_role: e.target.value || null } : x))}>
                            <option value="">— Escalate to —</option>
                            {TEMPLATE_ROLES.map((r) => <option key={r} value={r}>{r.replace(/_/g, " ")}</option>)}
                          </select>
                          <div className="flex items-center gap-2">
                            <label className="flex items-center gap-1.5 text-sm">
                              <Checkbox checked={s.requires_approval}
                                onCheckedChange={(v) => setSteps(steps.map((x, idx) => idx === i ? { ...x, requires_approval: !!v } : x))} />
                              Gate
                            </label>
                            <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={s.approver_role ?? ""} disabled={!s.requires_approval}
                              onChange={(e) => setSteps(steps.map((x, idx) => idx === i ? { ...x, approver_role: e.target.value || null } : x))}>
                              <option value="">— Approver —</option>
                              {TEMPLATE_ROLES.map((r) => <option key={r} value={r}>{r.replace(/_/g, " ")}</option>)}
                            </select>
                          </div>
                        </div>
                        <Button size="sm" variant="ghost" className="text-destructive shrink-0"
                          onClick={() => setSteps(steps.filter((_, idx) => idx !== i))}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    </Card>
                  ))}
                </TabsContent>

                <TabsContent value="bidform" className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-muted-foreground">These fields appear on the tender's Bid Form tab.</p>
                    <Button size="sm" variant="outline" onClick={() => setEditing({
                      ...editing, bid_form_schema: [...editing.bid_form_schema, { key: `field_${editing.bid_form_schema.length + 1}`, label: "", type: "text" }],
                    })}><Plus className="h-3.5 w-3.5 mr-1" />Add field</Button>
                  </div>
                  {editing.bid_form_schema.map((f, i) => (
                    <Card key={i} className="p-3">
                      <div className="grid sm:grid-cols-6 gap-2 items-center">
                        <Input className="sm:col-span-2" placeholder="Label" value={f.label}
                          onChange={(e) => setEditing({
                            ...editing,
                            bid_form_schema: editing.bid_form_schema.map((x, idx) => idx === i
                              ? { ...x, label: e.target.value, key: x.key || slugKey(e.target.value) } : x),
                          })} />
                        <select className="h-9 rounded-md border bg-background px-2 text-sm" value={f.type}
                          onChange={(e) => setEditing({
                            ...editing,
                            bid_form_schema: editing.bid_form_schema.map((x, idx) => idx === i ? { ...x, type: e.target.value as BidFieldType } : x),
                          })}>
                          {FIELD_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                        </select>
                        <Input className="sm:col-span-2" placeholder={f.type === "select" ? "Options, comma separated" : "Helper text"}
                          value={f.type === "select" ? (f.options ?? []).join(", ") : (f.help ?? "")}
                          onChange={(e) => setEditing({
                            ...editing,
                            bid_form_schema: editing.bid_form_schema.map((x, idx) => idx === i
                              ? (f.type === "select"
                                ? { ...x, options: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) }
                                : { ...x, help: e.target.value })
                              : x),
                          })} />
                        <div className="flex items-center gap-2">
                          <label className="flex items-center gap-1.5 text-sm">
                            <Checkbox checked={!!f.required}
                              onCheckedChange={(v) => setEditing({
                                ...editing,
                                bid_form_schema: editing.bid_form_schema.map((x, idx) => idx === i ? { ...x, required: !!v } : x),
                              })} />
                            Required
                          </label>
                          <Button size="sm" variant="ghost" className="text-destructive"
                            onClick={() => setEditing({ ...editing, bid_form_schema: editing.bid_form_schema.filter((_, idx) => idx !== i) })}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </Card>
                  ))}
                </TabsContent>

                <TabsContent value="costing" className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-muted-foreground">
                      Direct rows take amounts. Percentage rows are calculated on the direct-cost sub-total.
                    </p>
                    <Button size="sm" variant="outline" onClick={() => setEditing({
                      ...editing, costing_template: [...editing.costing_template, { key: `row_${editing.costing_template.length + 1}`, label: "", group: "direct" }],
                    })}><Plus className="h-3.5 w-3.5 mr-1" />Add row</Button>
                  </div>
                  {editing.costing_template.map((r, i) => (
                    <Card key={i} className="p-3">
                      <div className="grid sm:grid-cols-6 gap-2 items-center">
                        <Input className="sm:col-span-2" placeholder="Row label" value={r.label}
                          onChange={(e) => setEditing({
                            ...editing,
                            costing_template: editing.costing_template.map((x, idx) => idx === i
                              ? { ...x, label: e.target.value, key: x.key || slugKey(e.target.value) } : x),
                          })} />
                        <select className="h-9 rounded-md border bg-background px-2 text-sm" value={r.group}
                          onChange={(e) => setEditing({
                            ...editing,
                            costing_template: editing.costing_template.map((x, idx) => idx === i ? { ...x, group: e.target.value as CostingRowTemplate["group"] } : x),
                          })}>
                          {GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
                        </select>
                        <label className="flex items-center gap-1.5 text-sm">
                          <Checkbox checked={!!r.is_percent}
                            onCheckedChange={(v) => setEditing({
                              ...editing,
                              costing_template: editing.costing_template.map((x, idx) => idx === i ? { ...x, is_percent: !!v } : x),
                            })} />
                          Percentage
                        </label>
                        <Input type="number" placeholder="Default" value={r.default_value ?? ""}
                          onChange={(e) => setEditing({
                            ...editing,
                            costing_template: editing.costing_template.map((x, idx) => idx === i
                              ? { ...x, default_value: e.target.value === "" ? undefined : Number(e.target.value) } : x),
                          })} />
                        <Button size="sm" variant="ghost" className="text-destructive justify-self-start"
                          onClick={() => setEditing({ ...editing, costing_template: editing.costing_template.filter((_, idx) => idx !== i) })}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </Card>
                  ))}
                </TabsContent>
              </Tabs>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
