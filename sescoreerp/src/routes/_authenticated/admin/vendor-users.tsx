import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus, UserMinus, Mail, Shield } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { RoleGate } from "@/components/role-gate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ResponsiveTable } from "@/components/responsive-table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter,
  DrawerTitle, DrawerDescription,
} from "@/components/detail-drawer";
import { toast } from "sonner";
import {
  inviteVendorUser, revokeVendorUser, listVendorUsers,
} from "@/lib/vendor-users.functions";

export const Route = createFileRoute("/_authenticated/admin/vendor-users")({
  component: () => (
    <RoleGate route="/admin/users"><VendorUsersAdminPage /></RoleGate>
  ),
});

type Vendor = { id: string; name: string };

function VendorUsersAdminPage() {
  const qc = useQueryClient();
  const invite = useServerFn(inviteVendorUser);
  const revoke = useServerFn(revokeVendorUser);
  const list = useServerFn(listVendorUsers);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    vendor_id: "", email: "", full_name: "", password: "", role: "staff" as "owner" | "staff",
  });

  const { data: vendors = [] } = useQuery({
    queryKey: ["vendors-min"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vendors").select("id, name").order("name");
      if (error) throw error;
      return data as Vendor[];
    },
  });

  const { data, isLoading } = useQuery({
    queryKey: ["vendor-users"],
    queryFn: () => list({ data: undefined as any }),
  });
  const rows = (data?.rows ?? []) as any[];

  const inviteMut = useMutation({
    mutationFn: () => invite({ data: form }),
    onSuccess: (r) => {
      toast.success(`Invited vendor user for ${r.vendor}`);
      setOpen(false);
      setForm({ vendor_id: "", email: "", full_name: "", password: "", role: "staff" });
      qc.invalidateQueries({ queryKey: ["vendor-users"] });
    },
    onError: (e: any) => toast.error(e.message ?? "Failed to invite"),
  });

  const revokeMut = useMutation({
    mutationFn: (id: string) => revoke({ data: { vendor_user_id: id } }),
    onSuccess: () => {
      toast.success("Access revoked");
      qc.invalidateQueries({ queryKey: ["vendor-users"] });
    },
    onError: (e: any) => toast.error(e.message ?? "Failed to revoke"),
  });

  const stats = useMemo(() => ({
    total: rows.length,
    active: rows.filter((r) => r.is_active).length,
    owners: rows.filter((r) => r.role === "owner").length,
  }), [rows]);

  return (
    <div>
      <PageHeader
        title="Vendor Portal Users"
        subtitle="Provision external accounts so vendors can log in to their portal."
        action={
          <Button onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />Invite vendor user
          </Button>
        }
      />

      <div className="grid grid-cols-3 gap-3 mb-4">
        <Stat label="Total accounts" value={stats.total} />
        <Stat label="Active" value={stats.active} accent="emerald" />
        <Stat label="Owners" value={stats.owners} accent="sky" />
      </div>

      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        empty={isLoading ? "Loading…" : "No vendor users provisioned yet."}
        columns={[
          { key: "vendor", header: "Vendor", cell: (r) => (
            <div className="font-medium">{r.vendors?.name ?? "—"}</div>
          )},
          { key: "user", header: "User", cell: (r) => (
            <div>
              <div className="font-medium">{r.profile?.full_name || "—"}</div>
              <div className="text-xs text-muted-foreground flex items-center gap-1">
                <Mail className="h-3 w-3" />{r.profile?.email || "—"}
              </div>
            </div>
          )},
          { key: "role", header: "Role", cell: (r) => (
            <Badge variant="outline" className="capitalize">
              <Shield className="h-3 w-3 mr-1" />{r.role}
            </Badge>
          )},
          { key: "status", header: "Status", cell: (r) => (
            r.is_active
              ? <Badge className="bg-emerald-500/15 text-emerald-700 border border-emerald-500/30">Active</Badge>
              : <Badge variant="outline">Revoked</Badge>
          )},
          { key: "actions", header: "", cell: (r) => (
            r.is_active && (
              <Button size="sm" variant="ghost"
                onClick={() => revokeMut.mutate(r.id)}
                disabled={revokeMut.isPending}>
                <UserMinus className="h-3.5 w-3.5 mr-1" />Revoke
              </Button>
            )
          )},
        ]}
      />

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent size="md">
          <DrawerHeader>
            <DrawerTitle>Invite vendor portal user</DrawerTitle>
            <DrawerDescription>
              Creates a login linked to the selected vendor. Share the credentials securely.
            </DrawerDescription>
          </DrawerHeader>
          <DrawerBody className="space-y-3">
            <Field label="Vendor *">
              <Select value={form.vendor_id} onValueChange={(v) => setForm({ ...form, vendor_id: v })}>
                <SelectTrigger><SelectValue placeholder="Select vendor…" /></SelectTrigger>
                <SelectContent>
                  {vendors.map((v) => <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Full name *">
              <Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
            </Field>
            <Field label="Email *">
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
            <Field label="Temporary password *">
              <Input type="text" value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Min 8 characters" />
            </Field>
            <Field label="Portal role *">
              <Select value={form.role} onValueChange={(v: "owner" | "staff") => setForm({ ...form, role: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="owner">Owner (full vendor access)</SelectItem>
                  <SelectItem value="staff">Staff</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => inviteMut.mutate()}
              disabled={inviteMut.isPending || !form.vendor_id || !form.email || !form.full_name || form.password.length < 8}>
              {inviteMut.isPending ? "Inviting…" : "Send invite"}
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: any; accent?: "emerald" | "sky" }) {
  const tones: Record<string, string> = {
    emerald: "border-emerald-500/30 bg-emerald-500/5",
    sky: "border-sky-500/30 bg-sky-500/5",
  };
  return (
    <div className={`rounded-lg border p-3 ${accent ? tones[accent] : ""}`}>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-2xl font-bold mt-0.5">{value}</div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label>{label}</Label>{children}</div>;
}
