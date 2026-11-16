import { createFileRoute } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { ListPageShell } from "@/components/module-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger, DrawerFooter,
} from "@/components/detail-drawer";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { Plus, Loader2, Search, Pencil, Trash2, CalendarDays } from "lucide-react";

export const Route = createFileRoute("/_authenticated/hrms/holidays")({
  component: withRoleGate("/hrms/holidays", HolidaysPage),
});

interface Holiday {
  id: string;
  holiday_date: string;
  name: string;
  is_optional: boolean;
  notes: string | null;
}

type FormState = { id?: string; holiday_date: string; name: string; is_optional: boolean; notes: string };
const empty: FormState = { holiday_date: "", name: "", is_optional: false, notes: "" };

function HolidaysPage() {
  const { isAdmin, hasRole, user } = useAuth();
  const canEdit = isAdmin || hasRole("hr");
  const [rows, setRows] = useState<Holiday[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [year, setYear] = useState<string>(String(new Date().getFullYear()));
  const [form, setForm] = useState<FormState>(empty);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("company_holidays")
      .select("id, holiday_date, name, is_optional, notes")
      .order("holiday_date", { ascending: true });
    if (error) toast.error(error.message);
    else setRows((data ?? []) as Holiday[]);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const startCreate = () => { setForm(empty); setOpen(true); };
  const startEdit = (h: Holiday) => {
    setForm({ id: h.id, holiday_date: h.holiday_date, name: h.name, is_optional: h.is_optional, notes: h.notes ?? "" });
    setOpen(true);
  };

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.holiday_date) { toast.error("Date and name required"); return; }
    setBusy(true);
    const payload = {
      holiday_date: form.holiday_date,
      name: form.name.trim(),
      is_optional: form.is_optional,
      notes: form.notes.trim() || null,
    };
    const { error } = form.id
      ? await supabase.from("company_holidays").update(payload).eq("id", form.id)
      : await supabase.from("company_holidays").insert({ ...payload, created_by: user?.id ?? null });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(form.id ? "Holiday updated" : "Holiday added");
    setOpen(false); setForm(empty); load();
  };

  const onDelete = async () => {
    if (!deleteId) return;
    const { error } = await supabase.from("company_holidays").delete().eq("id", deleteId);
    if (error) { toast.error(error.message); return; }
    toast.success("Holiday removed");
    setDeleteId(null); load();
  };

  const years = Array.from(new Set(rows.map((r) => r.holiday_date.slice(0, 4)))).sort();
  const filtered = rows.filter((r) => {
    if (year !== "all" && r.holiday_date.slice(0, 4) !== year) return false;
    if (q && !`${r.name} ${r.notes ?? ""}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });

  return (
    <ListPageShell
      title="Company Holidays"
      subtitle={`${filtered.length} of ${rows.length} ${year !== "all" ? `in ${year}` : "total"}`}
      action={canEdit && (
        <Drawer open={open} onOpenChange={(o) => { setOpen(o); if (!o) setForm(empty); }}>
          <DrawerTrigger asChild>
            <Button onClick={startCreate}><Plus className="h-4 w-4 mr-1" /> Add holiday</Button>
          </DrawerTrigger>
          <DrawerContent>
            <DrawerHeader><DrawerTitle>{form.id ? "Edit holiday" : "New holiday"}</DrawerTitle></DrawerHeader>
            <form onSubmit={onSave} className="grid grid-cols-2 gap-3">
              <div className="col-span-1">
                <Label>Date *</Label>
                <Input type="date" required value={form.holiday_date}
                  onChange={(e) => setForm({ ...form, holiday_date: e.target.value })} />
              </div>
              <div className="col-span-1 flex items-end gap-2">
                <Switch checked={form.is_optional} onCheckedChange={(v) => setForm({ ...form, is_optional: v })} />
                <Label className="mb-2">Optional / restricted</Label>
              </div>
              <div className="col-span-2">
                <Label>Name *</Label>
                <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="col-span-2">
                <Label>Notes</Label>
                <Textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
              <DrawerFooter className="col-span-2">
                <Button type="submit" disabled={busy}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : form.id ? "Update" : "Save"}
                </Button>
              </DrawerFooter>
            </form>
          </DrawerContent>
        </Drawer>
      )}
    >
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search holidays…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="flex gap-1 flex-wrap">
          <Button size="sm" variant={year === "all" ? "default" : "outline"} onClick={() => setYear("all")}>All</Button>
          {years.map((y) => (
            <Button key={y} size="sm" variant={year === y ? "default" : "outline"} onClick={() => setYear(y)}>{y}</Button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="grid place-items-center h-40"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : filtered.length === 0 ? (
        <Card><CardContent className="p-6 text-sm text-muted-foreground text-center">
          No holidays found. {canEdit && "Click \"Add holiday\" to begin."}
        </CardContent></Card>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((h) => {
            const d = new Date(h.holiday_date + "T00:00:00");
            return (
              <Card key={h.id}>
                <CardContent className="p-4 flex items-start gap-3">
                  <div className="rounded-md border bg-muted/30 px-3 py-2 text-center min-w-[64px]">
                    <div className="text-[10px] uppercase text-muted-foreground">
                      {d.toLocaleString(undefined, { month: "short" })}
                    </div>
                    <div className="text-xl font-bold leading-none">{d.getDate()}</div>
                    <div className="text-[10px] text-muted-foreground">{d.getFullYear()}</div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold truncate">{h.name}</p>
                      {h.is_optional ? (
                        <Badge variant="secondary" className="text-[10px]">Optional</Badge>
                      ) : (
                        <Badge className="text-[10px]">Gazetted</Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                      <CalendarDays className="h-3 w-3" />
                      {d.toLocaleDateString(undefined, { weekday: "long" })}
                    </p>
                    {h.notes && <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{h.notes}</p>}
                    {canEdit && (
                      <div className="flex gap-1 mt-2">
                        <Button size="sm" variant="ghost" onClick={() => startEdit(h)}>
                          <Pencil className="h-3 w-3 mr-1" /> Edit
                        </Button>
                        <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive"
                          onClick={() => setDeleteId(h.id)}>
                          <Trash2 className="h-3 w-3 mr-1" /> Delete
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this holiday?</AlertDialogTitle>
            <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={onDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ListPageShell>
  );
}
