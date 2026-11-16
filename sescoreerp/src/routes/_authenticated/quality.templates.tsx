import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter } from "@/components/detail-drawer";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/quality/templates")({ component: TemplatesPage });

function TemplatesPage() {
  const [items, setItems] = useState<any[]>([]);
  const [open, setOpen] = useState(false);

  async function load() {
    const { data } = await supabase.from("qa_checklist_templates").select("*").order("name");
    setItems(data || []);
  }
  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setOpen(true)}><Plus className="w-4 h-4 mr-1" /> New checklist</Button>
      </div>
      <Card>
        <CardHeader><CardTitle className="text-base">Checklist templates ({items.length})</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {items.length === 0 && <div className="text-sm text-muted-foreground">No templates yet.</div>}
          {items.map((t) => (
            <div key={t.id} className="p-3 border rounded-md">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="text-sm font-medium">{t.name}</div>
                {t.category && <Badge variant="outline">{t.category}</Badge>}
                {!t.active && <Badge className="bg-slate-500/15 text-slate-700">inactive</Badge>}
                <span className="text-xs text-muted-foreground ml-auto">{Array.isArray(t.items) ? t.items.length : 0} items</span>
              </div>
              {Array.isArray(t.items) && t.items.length > 0 && (
                <ol className="text-xs text-muted-foreground mt-2 list-decimal pl-5 space-y-0.5">
                  {t.items.slice(0, 5).map((i: any, idx: number) => <li key={idx}>{i.label}{i.required ? " *" : ""}</li>)}
                  {t.items.length > 5 && <li className="list-none">…+{t.items.length - 5} more</li>}
                </ol>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
      <NewDrawer open={open} onClose={() => setOpen(false)} onSaved={load} />
    </div>
  );
}

function NewDrawer({ open, onClose, onSaved }: any) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [items, setItems] = useState<{ label: string; required: boolean }[]>([{ label: "", required: false }]);
  const [saving, setSaving] = useState(false);

  function update(idx: number, patch: any) {
    setItems(items.map((it, i) => i === idx ? { ...it, ...patch } : it));
  }
  function addItem() { setItems([...items, { label: "", required: false }]); }
  function removeItem(idx: number) { setItems(items.filter((_, i) => i !== idx)); }

  async function save() {
    const cleaned = items.filter((i) => i.label.trim());
    if (!name || cleaned.length === 0) { toast.error("Name + at least one item required"); return; }
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from("qa_checklist_templates").insert({
      name, category: category || null, items: cleaned, created_by: user?.id,
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Template created");
    setName(""); setCategory(""); setItems([{ label: "", required: false }]);
    onSaved(); onClose();
  }

  return (
    <Drawer open={open} onOpenChange={(o: boolean) => !o && onClose()}>
      <DrawerContent>
        <DrawerHeader><div className="font-semibold">New checklist template</div></DrawerHeader>
        <DrawerBody className="space-y-3">
          <div><Label>Name *</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Concrete pour pre-check" /></div>
          <div><Label>Category</Label><Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Civil / MEP / Finishing" /></div>
          <div>
            <Label>Items</Label>
            <div className="space-y-2 mt-1">
              {items.map((it, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <Input value={it.label} onChange={(e) => update(idx, { label: e.target.value })} placeholder={`Item ${idx + 1}`} />
                  <label className="text-xs flex items-center gap-1">
                    <input type="checkbox" checked={it.required} onChange={(e) => update(idx, { required: e.target.checked })} /> req
                  </label>
                  <Button variant="ghost" size="icon" onClick={() => removeItem(idx)}><X className="w-4 h-4" /></Button>
                </div>
              ))}
              <Button variant="outline" size="sm" onClick={addItem}><Plus className="w-3 h-3 mr-1" /> Add item</Button>
            </div>
          </div>
        </DrawerBody>
        <DrawerFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Create"}</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
