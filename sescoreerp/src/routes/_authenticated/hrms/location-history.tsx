import { createFileRoute } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ListPageShell } from "@/components/module-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MapContainer, TileLayer, Marker, Popup, Circle, Polyline, CircleMarker } from "react-leaflet";
import L from "leaflet";
import { Loader2, MapPin, Clock } from "lucide-react";
import { haversineMeters } from "@/lib/geo";

export const Route = createFileRoute("/_authenticated/hrms/location-history")({
  component: withRoleGate("/hrms/location-history", LocationHistoryPage),
});

const icon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41], iconAnchor: [12, 41],
});

interface Emp { id: string; full_name: string; employee_code: string; }
interface Loc { id: number; lat: number; lng: number; accuracy: number | null; recorded_at: string; }
interface Site { id: string; name: string; lat: number | null; lng: number | null; geofence_radius_m: number | null; }

function LocationHistoryPage() {
  const [emps, setEmps] = useState<Emp[]>([]);
  const [empId, setEmpId] = useState<string>("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [locs, setLocs] = useState<Loc[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      const [{ data: e }, { data: s }] = await Promise.all([
        supabase.from("employees").select("id, full_name, employee_code").eq("employment_status", "active").order("full_name"),
        supabase.from("sites").select("id, name, lat, lng, geofence_radius_m"),
      ]);
      setEmps((e ?? []) as Emp[]);
      setSites((s ?? []) as Site[]);
      if (e && e.length && !empId) setEmpId(e[0].id);
    })();
    // eslint-disable-next-line
  }, []);

  useEffect(() => {
    if (!empId || !date) return;
    setLoading(true);
    // Day boundaries in the viewer's local timezone (not UTC), so an IST day
    // shows 00:00–23:59 IST rather than 05:30–05:30.
    const start = new Date(`${date}T00:00:00`);
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000 - 1);
    const from = start.toISOString();
    const to = end.toISOString();
    supabase.from("employee_locations")
      .select("id, lat, lng, accuracy, recorded_at")
      .eq("employee_id", empId)
      .gte("recorded_at", from).lte("recorded_at", to)
      .order("recorded_at", { ascending: true })
      .limit(5000)
      .then(({ data }) => { setLocs((data ?? []) as Loc[]); setLoading(false); });
  }, [empId, date]);

  const totalMeters = useMemo(() => {
    let sum = 0;
    for (let i = 1; i < locs.length; i++) sum += haversineMeters(locs[i - 1].lat, locs[i - 1].lng, locs[i].lat, locs[i].lng);
    return sum;
  }, [locs]);

  const center = useMemo<[number, number]>(() => {
    if (locs.length) return [locs[Math.floor(locs.length / 2)].lat, locs[Math.floor(locs.length / 2)].lng];
    if (sites.length && sites[0].lat && sites[0].lng) return [sites[0].lat, sites[0].lng];
    return [22.9734, 78.6569];
  }, [locs, sites]);

  const first = locs[0], last = locs[locs.length - 1];
  const emp = emps.find((e) => e.id === empId);

  return (
    <ListPageShell title="Location History" subtitle="Replay any employee's day-by-day GPS trail with geofence context.">
      <Card className="mb-4">
        <CardContent className="p-4 grid gap-3 sm:grid-cols-[1fr,180px,auto] items-end">
          <div>
            <Label className="text-xs">Employee</Label>
            <Select value={empId} onValueChange={setEmpId}>
              <SelectTrigger><SelectValue placeholder="Select employee" /></SelectTrigger>
              <SelectContent>
                {emps.map((e) => <SelectItem key={e.id} value={e.id}>{e.full_name} · {e.employee_code}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Date</Label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="flex gap-2 flex-wrap">
            <Badge variant="secondary">{locs.length} pings</Badge>
            <Badge variant="secondary">{(totalMeters / 1000).toFixed(2)} km</Badge>
            {first && <Badge variant="outline"><Clock className="h-3 w-3 mr-1" />{new Date(first.recorded_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</Badge>}
            {last && last !== first && <Badge variant="outline"><Clock className="h-3 w-3 mr-1" />{new Date(last.recorded_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</Badge>}
          </div>
        </CardContent>
      </Card>

      <div className="grid lg:grid-cols-[1fr,340px] gap-4">
        <Card>
          <CardContent className="p-0 rounded-lg overflow-hidden">
            {loading ? (
              <div className="h-[65vh] grid place-items-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
            ) : (
              <div style={{ height: "65vh", width: "100%" }}>
                <MapContainer center={center} zoom={locs.length ? 14 : 5} style={{ height: "100%", width: "100%" }}>
                  <TileLayer attribution='&copy; OpenStreetMap' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                  {sites.filter((s) => s.lat && s.lng).map((s) => (
                    <Circle key={s.id} center={[s.lat!, s.lng!]} radius={s.geofence_radius_m ?? 200} pathOptions={{ color: "#10b981", fillOpacity: 0.08, weight: 1 }}>
                      <Popup><span className="text-xs font-semibold">{s.name}</span></Popup>
                    </Circle>
                  ))}
                  {locs.length >= 2 && (
                    <Polyline positions={locs.map((p) => [p.lat, p.lng] as [number, number])} pathOptions={{ color: "#dc2626", weight: 3, opacity: 0.7 }} />
                  )}
                  {locs.map((p) => (
                    <CircleMarker key={p.id} center={[p.lat, p.lng]} radius={3} pathOptions={{ color: "#dc2626", fillOpacity: 0.6, weight: 1 }} />
                  ))}
                  {first && (
                    <Marker position={[first.lat, first.lng]} icon={icon}>
                      <Popup><b>Start</b><br />{new Date(first.recorded_at).toLocaleString("en-IN")}</Popup>
                    </Marker>
                  )}
                  {last && last !== first && (
                    <Marker position={[last.lat, last.lng]} icon={icon}>
                      <Popup><b>Latest</b><br />{new Date(last.recorded_at).toLocaleString("en-IN")}</Popup>
                    </Marker>
                  )}
                </MapContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-0">
            <div className="p-3 border-b">
              <p className="text-sm font-semibold">{emp?.full_name ?? "—"}</p>
              <p className="text-xs text-muted-foreground">{emp?.employee_code} · {date}</p>
            </div>
            <div className="max-h-[57vh] overflow-y-auto divide-y">
              {locs.length === 0 && (
                <p className="p-6 text-sm text-muted-foreground text-center">No pings recorded for this day.</p>
              )}
              {locs.slice().reverse().map((p) => (
                <div key={p.id} className="p-3 text-xs flex gap-2">
                  <MapPin className="h-3 w-3 mt-0.5 text-muted-foreground shrink-0" />
                  <div className="min-w-0">
                    <p className="font-medium">{new Date(p.recorded_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</p>
                    <p className="text-muted-foreground truncate">{p.lat.toFixed(5)}, {p.lng.toFixed(5)}{p.accuracy != null ? ` · ±${Math.round(p.accuracy)} m` : ""}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </ListPageShell>
  );
}
