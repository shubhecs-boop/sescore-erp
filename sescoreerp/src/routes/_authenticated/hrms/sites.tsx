import { createFileRoute } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ListPageShell } from "@/components/module-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { MapContainer, TileLayer, Marker, Circle, useMapEvents } from "react-leaflet";
import L from "leaflet";
import { Plus, MapPin, Trash2, Pencil, Loader2, Crosshair } from "lucide-react";
import { EmptyState } from "@/components/empty-state";

export const Route = createFileRoute("/_authenticated/hrms/sites")({
  component: withRoleGate("/hrms/sites", SitesPage),
});

const icon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41], iconAnchor: [12, 41],
});

interface Site {
  id: string;
  name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  geofence_radius_m: number | null;
  project_id: string | null;
}
interface Project { id: string; name: string; }

function PickOnMap({ value, onChange }: { value: { lat: number; lng: number }; onChange: (v: { lat: number; lng: number }) => void; }) {
  useMapEvents({ click: (e) => onChange({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return <Marker position={[value.lat, value.lng]} icon={icon} />;
}

function SitesPage() {
  const [sites, setSites] = useState<Site[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Site | null>(null);

  const empty: Site = { id: "", name: "", address: "", lat: 22.9734, lng: 78.6569, geofence_radius_m: 200, project_id: null };
  const [form, setForm] = useState<Site>(empty);

  const load = async () => {
    setLoading(true);
    const [{ data: s }, { data: p }] = await Promise.all([
      supabase.from("sites").select("*").order("name"),
      supabase.from("projects").select("id, name").order("name"),
    ]);
    setSites((s ?? []) as Site[]);
    setProjects((p ?? []) as Project[]);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const openNew = () => { setEditing(null); setForm(empty); setOpen(true); };
  const openEdit = (s: Site) => { setEditing(s); setForm({ ...s, lat: s.lat ?? 22.9734, lng: s.lng ?? 78.6569, geofence_radius_m: s.geofence_radius_m ?? 200 }); setOpen(true); };

  const save = async () => {
    if (!form.name.trim()) return toast.error("Name required");
    if (form.lat == null || form.lng == null) return toast.error("Pick a location on the map");
    const payload = {
      name: form.name.trim(),
      address: form.address || null,
      lat: form.lat, lng: form.lng,
      geofence_radius_m: form.geofence_radius_m ?? 200,
      project_id: form.project_id || null,
    };
    const { error } = editing
      ? await supabase.from("sites").update(payload).eq("id", editing.id)
      : await supabase.from("sites").insert(payload);
    if (error) return toast.error(error.message);
    toast.success(editing ? "Site updated" : "Site created");
    setOpen(false); load();
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this site?")) return;
    const { error } = await supabase.from("sites").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Deleted"); load();
  };

  const useMyLocation = () => {
    if (!navigator.geolocation) return toast.error("Geolocation unavailable");
    navigator.geolocation.getCurrentPosition(
      (p) => setForm((f) => ({ ...f, lat: p.coords.latitude, lng: p.coords.longitude })),
      (e) => toast.error(e.message),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  return (
    <ListPageShell title="Sites & Geofences" subtitle="Define project sites with a geofence radius. Field punches inside the radius are auto-tagged.">
      <div className="flex justify-end mb-4">
        <Button onClick={openNew}><Plus className="h-4 w-4 mr-1" /> New site</Button>
      </div>

      {loading ? <Card><CardContent className="p-6"><Loader2 className="h-5 w-5 animate-spin" /></CardContent></Card>
        : sites.length === 0 ? <EmptyState icon={MapPin} title="No sites yet" description="Create your first site to enable geofenced attendance." />
        : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {sites.map((s) => (
              <Card key={s.id}>
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{s.name}</p>
                      {s.address && <p className="text-xs text-muted-foreground">{s.address}</p>}
                    </div>
                    <Badge variant="secondary">{s.geofence_radius_m ?? 200} m</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {s.lat?.toFixed(5)}, {s.lng?.toFixed(5)}
                    {s.project_id && projects.find(p => p.id === s.project_id) && <> · {projects.find(p => p.id === s.project_id)?.name}</>}
                  </p>
                  <div className="flex gap-2 pt-1">
                    <Button size="sm" variant="ghost" onClick={() => openEdit(s)}><Pencil className="h-3 w-3 mr-1" /> Edit</Button>
                    <Button size="sm" variant="ghost" onClick={() => remove(s.id)}><Trash2 className="h-3 w-3 mr-1 text-destructive" /> Delete</Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>{editing ? "Edit site" : "New site"}</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <div><Label>Name *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
              <div>
                <Label>Project</Label>
                <select className="w-full h-10 px-3 rounded-md border bg-background text-sm" value={form.project_id ?? ""} onChange={(e) => setForm({ ...form, project_id: e.target.value || null })}>
                  <option value="">— None —</option>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
            </div>
            <div><Label>Address</Label><Input value={form.address ?? ""} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
            <div className="grid gap-2 sm:grid-cols-3">
              <div><Label>Latitude</Label><Input type="number" step="any" value={form.lat ?? ""} onChange={(e) => setForm({ ...form, lat: e.target.value ? Number(e.target.value) : null })} /></div>
              <div><Label>Longitude</Label><Input type="number" step="any" value={form.lng ?? ""} onChange={(e) => setForm({ ...form, lng: e.target.value ? Number(e.target.value) : null })} /></div>
              <div><Label>Radius (m)</Label><Input type="number" value={form.geofence_radius_m ?? 200} onChange={(e) => setForm({ ...form, geofence_radius_m: Number(e.target.value) })} /></div>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={useMyLocation}><Crosshair className="h-3 w-3 mr-1" /> Use my current location</Button>
            <div className="rounded-md overflow-hidden border" style={{ height: 320 }}>
              <MapContainer center={[form.lat ?? 22.9734, form.lng ?? 78.6569]} zoom={form.lat ? 15 : 5} style={{ height: "100%", width: "100%" }} key={`${form.lat}-${form.lng}`}>
                <TileLayer attribution='&copy; OpenStreetMap' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                {form.lat != null && form.lng != null && (
                  <>
                    <PickOnMap value={{ lat: form.lat, lng: form.lng }} onChange={(v) => setForm({ ...form, ...v })} />
                    <Circle center={[form.lat, form.lng]} radius={form.geofence_radius_m ?? 200} pathOptions={{ color: "#10b981", fillOpacity: 0.15 }} />
                  </>
                )}
              </MapContainer>
            </div>
            <p className="text-xs text-muted-foreground">Click anywhere on the map to set the site location.</p>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save}>{editing ? "Save" : "Create"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ListPageShell>
  );
}
