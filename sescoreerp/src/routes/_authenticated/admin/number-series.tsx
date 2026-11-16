import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { ResponsiveTable } from "@/components/responsive-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/number-series")({ component: NumberSeriesPage });

type Form = { id?: string; doc_type: string; prefix: string; suffix: string; padding: number; next_number: number; fy_reset: boolean };
const empty: Form = { doc_type: "", prefix: "", suffix: "", padding: 4, next_number: 1, fy_reset: true };

const DOC_TYPES = ["PO", "GRN", "RFQ", "INDENT", "INVOICE", "BILL", "JOURNAL", "PAYMENT", "RA_BILL", "SC_BILL", "WORK_ORDER", "TENDER", "QUOTATION"];

function NumberSeriesPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(empty);

  const { data = [], isLoading } = useQuery({
    queryKey: ["number-series"],
    queryFn: async () => (await supabase.from("number_series" as never).select("*").order("doc_type")).data ?? [],
  });

  const save = useMutation({
    mutationFn: async (f: Form) => {
      if (!f.doc_type.trim()) throw new Error("Document type required");
      const payload = { doc_type: f.doc_type.toUpperCase(), prefix: f.prefix || null, suffix: f.suffix || null, padding: f.padding, next_number: f.next_number, fy_reset: f.fy_reset };
      const t = supabase.from("number_series" as never) as any;
      const { error } = f.id ? await t.update(payload).eq("id", f.id) : await t.insert(payload);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Saved"); setOpen(false); setForm(empty); qc.invalidateQueries({ queryKey: ["number-series"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const preview = (r: any) => `${r.prefix ?? ""}${String(r.next_number).padStart(r.padding, "0")}${r.suffix ?? ""}`;

  return (
    <div>
      <PageHeader title="Numbering Series" subtitle="Configure document numbering format and next-number counters."
        action={<Button onClick={() => { setForm(empty); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />New series</Button>} />
      <ResponsiveTable rows={data as any[]} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No series configured."}
        columns={[
          { key: "type", header: "Doc Type", cell: (r) => <span className="font-mono text-xs font-semibold">{r.doc_type}</span> },
          { key: "fmt", header: "Format", cell: (r) => <span className="font-mono text-xs">{r.prefix ?? ""}{"#".repeat(r.padding)}{r.suffix ?? ""}</span>, hideOnMobile: true },
          { key: "next", header: "Next #", cell: (r) => <span className="font-mono text-xs text-primary">{preview(r)}</span> },
          { key: "fy", header: "FY Reset", cell: (r) => r.fy_reset ? "Yes" : "No", hideOnMobile: true },
          { key: "act", header: "", cell: (r) => <Button size="sm" variant="outline" onClick={() => { setForm({ id: r.id, doc_type: r.doc_type, prefix: r.prefix ?? "", suffix: r.suffix ?? "", padding: r.padding, next_number: r.next_number, fy_reset: r.fy_reset }); setOpen(true); }}>Edit</Button> },
        ]} />
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>{form.id ? "Edit series" : "New series"}</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div><Label>Document type *</Label>
              <Input list="doctypes" value={form.doc_type} onChange={(e) => setForm({ ...form, doc_type: e.target.value })} placeholder="e.g. PO, INVOICE" />
              <datalist id="doctypes">{DOC_TYPES.map((d) => <option key={d} value={d} />)}</datalist>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Prefix</Label><Input value={form.prefix} onChange={(e) => setForm({ ...form, prefix: e.target.value })} placeholder="PO/2526/" /></div>
              <div><Label>Suffix</Label><Input value={form.suffix} onChange={(e) => setForm({ ...form, suffix: e.target.value })} /></div>
              <div><Label>Padding</Label><Input type="number" min={1} max={10} value={form.padding} onChange={(e) => setForm({ ...form, padding: Number(e.target.value) })} /></div>
              <div><Label>Next number</Label><Input type="number" min={1} value={form.next_number} onChange={(e) => setForm({ ...form, next_number: Number(e.target.value) })} /></div>
            </div>
            <div className="flex items-center gap-3"><Switch checked={form.fy_reset} onCheckedChange={(v) => setForm({ ...form, fy_reset: v })} /><Label>Reset every financial year</Label></div>
            <div className="rounded border bg-muted/30 p-3 text-sm">Preview: <span className="font-mono">{form.prefix}{String(form.next_number).padStart(form.padding, "0")}{form.suffix}</span></div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => save.mutate(form)} disabled={save.isPending}>Save</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
