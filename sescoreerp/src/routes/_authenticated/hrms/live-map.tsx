import { createFileRoute } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ListPageShell } from "@/components/module-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { MapContainer, TileLayer, Marker, Popup, Circle, Polyline } from "react-leaflet";
import L from "leaflet";
import { Loader2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/hrms/live-map")({ component: withRoleGate("/hrms/live-map", LiveMapPage) });

// Fix default marker icon for Leaflet+bundlers
const icon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41], iconAnchor: [12, 41],
});

interface Loc { id: number; employee_id: string; lat: number; lng: number; recorded_at: string; }
interface Emp { id: string; full_name: string; employee_code: string; }
interface Site { id: string; name: string; lat: number | null; lng: number | null; geofence_radius_m: number | null; }

const TRAIL_COLORS = ["#2563eb", "#dc2626", "#059669", "#d97706", "#7c3aed", "#0891b2", "#db2777"];

function LiveMapPage() {
  const [allLocs, setAllLocs] = useState<Loc[]>([]);
  const [emps, setEmps] = useState<Record<string, Emp>>({});
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const since = new Date(Date.now() - 8 * 3600 * 1000).toISOString();
    const [{ data: l }, { data: s }] = await Promise.all([
      supabase.from("employee_locations").select("*").gte("recorded_at", since).order("recorded_at", { ascending: true }).limit(2000),
      supabase.from("sites").select("id, name, lat, lng, geofence_radius_m"),
    ]);
    const list = (l ?? []) as Loc[];
    setAllLocs(list);
    setSites((s ?? []) as Site[]);
    const ids = Array.from(new Set(list.map((x) => x.employee_id)));
    if (ids.length) {
      const { data: e } = await supabase.from("employees").select("id, full_name, employee_code").in("id", ids);
      const map: Record<string, Emp> = {}; (e ?? []).forEach((x) => { map[x.id] = x as Emp; }); setEmps(map);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    const ch = supabase.channel("emp-locations")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "employee_locations" }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, []);

  // Group locations by employee, latest first
  const byEmp = useMemo(() => {
    const m = new Map<string, Loc[]>();
    for (const l of allLocs) {
      const arr = m.get(l.employee_id) ?? [];
      arr.push(l);
      m.set(l.employee_id, arr);
    }
    return m;
  }, [allLocs]);

  const latest = useMemo(() => {
    const out: Loc[] = [];
    byEmp.forEach((arr) => { out.push(arr[arr.length - 1]); });
    return out;
  }, [byEmp]);

  const center = useMemo<[number, number]>(() => {
    if (latest.length) return [latest[0].lat, latest[0].lng];
    if (sites.length && sites[0].lat && sites[0].lng) return [sites[0].lat, sites[0].lng];
    return [22.9734, 78.6569];
  }, [latest, sites]);

  return (
    <ListPageShell title="Live Employee Map" subtitle={`${latest.length} active · last 8h trail · ${sites.length} sites`}>
      <Card>
        <CardContent className="p-0 overflow-hidden rounded-lg">
          {loading ? (
            <div className="h-[60vh] grid place-items-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
          ) : (
            <div style={{ height: "70vh", width: "100%" }}>
              <MapContainer center={center} zoom={latest.length ? 12 : 5} style={{ height: "100%", width: "100%" }}>
                <TileLayer attribution='&copy; OpenStreetMap' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                {sites.filter(s => s.lat && s.lng).map((s) => (
                  <Circle key={s.id} center={[s.lat!, s.lng!]} radius={s.geofence_radius_m ?? 200} pathOptions={{ color: "#10b981", fillOpacity: 0.08, weight: 1 }}>
                    <Popup><span className="text-xs font-semibold">{s.name}</span></Popup>
                  </Circle>
                ))}
                {Array.from(byEmp.entries()).map(([empId, arr], idx) => {
                  if (arr.length < 2) return null;
                  const color = TRAIL_COLORS[idx % TRAIL_COLORS.length];
                  return <Polyline key={empId} positions={arr.map((p) => [p.lat, p.lng] as [number, number])} pathOptions={{ color, weight: 3, opacity: 0.6 }} />;
                })}
                {latest.map((l) => (
                  <Marker key={l.id} position={[l.lat, l.lng]} icon={icon}>
                    <Popup>
                      <div className="text-sm">
                        <p className="font-semibold">{emps[l.employee_id]?.full_name || "Employee"}</p>
                        <p className="text-xs text-muted-foreground">{emps[l.employee_id]?.employee_code}</p>
                        <p className="text-xs mt-1">Last: {new Date(l.recorded_at).toLocaleString("en-IN")}</p>
                        <p className="text-xs">{(byEmp.get(l.employee_id)?.length ?? 0)} pings · 8h</p>
                      </div>
                    </Popup>
                  </Marker>
                ))}
              </MapContainer>
            </div>
          )}
        </CardContent>
      </Card>
      {latest.length === 0 && !loading && (
        <p className="text-sm text-muted-foreground mt-3 text-center">No live pings yet. Once employees check in via Field Punch, their location and trail appear here in real time.</p>
      )}
    </ListPageShell>
  );
}
