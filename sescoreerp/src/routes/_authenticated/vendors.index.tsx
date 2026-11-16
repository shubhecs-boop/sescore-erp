import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Pencil, ShieldCheck, Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { ResponsiveTable } from "@/components/responsive-table";
import {
  Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter,
  DrawerTitle, DrawerDescription,
} from "@/components/detail-drawer";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/vendors/")({ component: VendorsPage });

type Vendor = {
  id: string; name: string; contact_person: string | null; email: string | null;
  phone: string | null; address: string | null; gstin: string | null;
  category: string | null; approved: boolean | null; oem_for: string | null;
  rating: number | null; notes: string | null;
};

const empty: Partial<Vendor> = { name: "", category: "", approved: false, rating: 0 };

function VendorsPage() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<Partial<Vendor>>(empty);

  const { data: vendors = [], isLoading } = useQuery({
    queryKey: ["vendors"],
    queryFn: async () => {
      const { data, error } = await supabase.from("vendors").select("*").order("name");
      if (error) throw error;
      return data as Vendor[];
    },
  });

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return vendors;
    return vendors.filter((v) =>
      [v.name, v.category, v.gstin, v.contact_person, v.oem_for].some((x) => x?.toLowerCase().includes(s))
    );
  }, [vendors, q]);

  const stats = useMemo(() => ({
    total: vendors.length,
    approved: vendors.filter((v) => v.approved).length,
    oem: vendors.filter((v) => v.oem_for).length,
    avgRating: (vendors.reduce((s, v) => s + (Number(v.rating) || 0), 0) / Math.max(vendors.length, 1)).toFixed(1),
  }), [vendors]);

  const upsert = useMutation({
    mutationFn: async (v: Partial<Vendor>) => {
      if (!v.name?.trim()) throw new Error("Name is required");
      const payload = {
        name: v.name, contact_person: v.contact_person, email: v.email, phone: v.phone,
        address: v.address, gstin: v.gstin, category: v.category, approved: !!v.approved,
        oem_for: v.oem_for, rating: v.rating ? Number(v.rating) : null, notes: v.notes,
      };
      if (v.id) {
        const { error } = await supabase.from("vendors").update(payload).eq("id", v.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("vendors").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => { toast.success("Vendor saved"); setOpen(false); qc.invalidateQueries({ queryKey: ["vendors"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const toggleApproved = useMutation({
    mutationFn: async (v: Vendor) => {
      const { error } = await supabase.from("vendors").update({ approved: !v.approved }).eq("id", v.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["vendors"] }),
  });

  return (
    <div>
      <PageHeader
        title="Vendors"
        subtitle="Master list of suppliers, OEMs and service providers."
        action={
          <Button onClick={() => { setEdit(empty); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />New Vendor</Button>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Stat label="Total vendors" value={stats.total} />
        <Stat label="Approved" value={stats.approved} accent="emerald" />
        <Stat label="OEM authorised" value={stats.oem} accent="sky" />
        <Stat label="Avg rating" value={`${stats.avgRating}/5`} accent="amber" />
      </div>

      <div className="relative max-w-md mb-3">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input placeholder="Search by name, category, GSTIN…" className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <ResponsiveTable
        rows={filtered}
        rowKey={(r) => r.id}
        empty={isLoading ? "Loading…" : "No vendors yet. Add your first one."}
        columns={[
          { key: "name", header: "Name", cell: (r) => (
            <div>
              <div className="font-medium">{r.name}</div>
              <div className="text-xs text-muted-foreground">{r.contact_person || "—"}</div>
            </div>
          )},
          { key: "category", header: "Category", cell: (r) => r.category || <span className="text-muted-foreground">—</span> },
          { key: "gstin", header: "GSTIN", cell: (r) => <span className="font-mono text-xs">{r.gstin || "—"}</span>, hideOnMobile: true },
          { key: "phone", header: "Contact", cell: (r) => (
            <div className="text-xs">
              <div>{r.phone || "—"}</div>
              <div className="text-muted-foreground">{r.email || ""}</div>
            </div>
          ), hideOnMobile: true },
          { key: "rating", header: "Rating", cell: (r) => r.rating != null ? <div className="flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />{Number(r.rating).toFixed(1)}</div> : "—" },
          { key: "approved", header: "Approved", cell: (r) => (
            <button onClick={() => toggleApproved.mutate(r)} className="cursor-pointer">
              {r.approved
                ? <Badge className="bg-emerald-500/15 text-emerald-700 border border-emerald-500/30"><ShieldCheck className="h-3 w-3 mr-1" />Approved</Badge>
                : <Badge variant="outline">Pending</Badge>}
            </button>
          )},
          { key: "actions", header: "", cell: (r) => (
            <Button size="sm" variant="ghost" onClick={() => { setEdit(r); setOpen(true); }}><Pencil className="h-3.5 w-3.5" /></Button>
          )},
        ]}
      />

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent size="lg">
          <DrawerHeader>
            <DrawerTitle>{edit.id ? "Edit Vendor" : "New Vendor"}</DrawerTitle>
            <DrawerDescription>Maintain supplier details, KYC and OEM authorisation.</DrawerDescription>
          </DrawerHeader>
          <DrawerBody className="space-y-3">
            <Field label="Name *"><Input value={edit.name || ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Category"><Input value={edit.category || ""} onChange={(e) => setEdit({ ...edit, category: e.target.value })} placeholder="ELV, OFC, Civil…" /></Field>
              <Field label="OEM authorised for"><Input value={edit.oem_for || ""} onChange={(e) => setEdit({ ...edit, oem_for: e.target.value })} placeholder="Schneider, Cisco…" /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Contact person"><Input value={edit.contact_person || ""} onChange={(e) => setEdit({ ...edit, contact_person: e.target.value })} /></Field>
              <Field label="Phone"><Input value={edit.phone || ""} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Email"><Input value={edit.email || ""} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></Field>
              <Field label="GSTIN"><Input value={edit.gstin || ""} onChange={(e) => setEdit({ ...edit, gstin: e.target.value })} /></Field>
            </div>
            <Field label="Address"><Textarea rows={2} value={edit.address || ""} onChange={(e) => setEdit({ ...edit, address: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Rating (0-5)"><Input type="number" step="0.1" min="0" max="5" value={edit.rating ?? ""} onChange={(e) => setEdit({ ...edit, rating: Number(e.target.value) })} /></Field>
              <Field label="Status">
                <label className="flex items-center gap-2 h-9 px-3 border rounded-md text-sm cursor-pointer">
                  <input type="checkbox" checked={!!edit.approved} onChange={(e) => setEdit({ ...edit, approved: e.target.checked })} />
                  Approved vendor
                </label>
              </Field>
            </div>
            <Field label="Notes"><Textarea rows={3} value={edit.notes || ""} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></Field>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => upsert.mutate(edit)} disabled={upsert.isPending}>{upsert.isPending ? "Saving…" : "Save"}</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: any; accent?: "emerald" | "sky" | "amber" }) {
  const tones: Record<string, string> = {
    emerald: "border-emerald-500/30 bg-emerald-500/5",
    sky: "border-sky-500/30 bg-sky-500/5",
    amber: "border-amber-500/30 bg-amber-500/5",
  };
  return (
    <div className={`rounded-lg border p-3 ${accent ? tones[accent] : ""}`}>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-2xl font-bold mt-0.5">{value}</div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}
