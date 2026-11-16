import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { ListPageShell } from "@/components/module-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { MapPin, Loader2, Clock, LogIn, LogOut } from "lucide-react";
import { nearestSite, type SiteLite } from "@/lib/geo";

export const Route = createFileRoute("/_authenticated/hrms/attendance")({ component: AttendancePage });

interface Att { id: string; attendance_date: string; check_in: string | null; check_out: string | null; status: string; check_in_address: string | null; total_hours: number | null; }

function fmtTime(t: string | null) { return t ? new Date(t).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "—"; }

function AttendancePage() {
  const { user } = useAuth();
  const [empId, setEmpId] = useState<string | null>(null);
  const [today, setToday] = useState<Att | null>(null);
  const [history, setHistory] = useState<Att[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [sites, setSites] = useState<SiteLite[]>([]);

  const todayStr = new Date().toISOString().slice(0, 10);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const { data: emp } = await supabase.from("employees").select("id").eq("user_id", user.id).maybeSingle();
    if (!emp) { setLoading(false); return; }
    setEmpId(emp.id);
    const [{ data: t }, { data: h }, { data: s }] = await Promise.all([
      supabase.from("attendance").select("*").eq("employee_id", emp.id).eq("attendance_date", todayStr).maybeSingle(),
      supabase.from("attendance").select("*").eq("employee_id", emp.id).order("attendance_date", { ascending: false }).limit(15),
      supabase.from("sites").select("id, name, lat, lng, geofence_radius_m"),
    ]);
    setToday((t as Att | null) ?? null);
    setHistory((h ?? []) as Att[]);
    setSites((s ?? []) as SiteLite[]);
    setLoading(false);
  };
  useEffect(() => { load(); }, [user?.id]);

  const getPosition = () => new Promise<GeolocationPosition>((res, rej) => {
    if (!navigator.geolocation) return rej(new Error("Geolocation not supported"));
    navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true, timeout: 10000 });
  });

  const checkIn = async () => {
    if (!empId) return toast.error("Your account isn't linked to an employee profile yet. Ask HR to add you.");
    setBusy(true);
    try {
      const pos = await getPosition();
      const now = new Date().toISOString();
      const near = nearestSite(pos.coords.latitude, pos.coords.longitude, sites);
      const siteId = near?.inside ? near.site.id : null;
      const { error } = await supabase.from("attendance").insert({
        employee_id: empId, attendance_date: todayStr, check_in: now,
        check_in_lat: pos.coords.latitude, check_in_lng: pos.coords.longitude,
        check_in_accuracy_m: pos.coords.accuracy,
        site_id: siteId, status: "present",
      });
      if (error) throw error;
      await supabase.from("employee_locations").insert({ employee_id: empId, lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy });
      toast.success(near?.inside ? `Checked in at ${near.site.name}` : near ? `Checked in (outside ${near.site.name} by ${Math.round(near.distance)} m)` : "Checked in");
      load();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const checkOut = async () => {
    if (!today) return;
    setBusy(true);
    try {
      const pos = await getPosition();
      const now = new Date().toISOString();
      const checkInTime = today.check_in ? new Date(today.check_in).getTime() : Date.now();
      const hours = Math.max(0, (Date.now() - checkInTime) / 3600000);
      const { error } = await supabase.from("attendance").update({
        check_out: now, check_out_lat: pos.coords.latitude, check_out_lng: pos.coords.longitude,
        total_hours: Number(hours.toFixed(2)),
      }).eq("id", today.id);
      if (error) throw error;
      toast.success("Checked out"); load();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <ListPageShell title="My Attendance" subtitle="GPS-stamped check-in / check-out from any device.">
      <Card className="mb-4">
        <CardContent className="p-6">
          {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : !empId ? (
            <p className="text-sm text-muted-foreground">Your login isn't linked to an employee record yet. Ask HR to create your employee profile and link your email.</p>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wider">Today · {todayStr}</p>
                <p className="text-2xl font-bold mt-1">{today?.check_in ? fmtTime(today.check_in) + " → " + fmtTime(today.check_out) : "Not checked in"}</p>
                <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                  <Clock className="h-3 w-3" /> {today?.total_hours ? `${today.total_hours} hrs logged` : "—"}
                </p>
              </div>
              <div className="flex gap-2">
                {!today?.check_in && <Button onClick={checkIn} disabled={busy}><LogIn className="h-4 w-4 mr-1" /> Check in</Button>}
                {today?.check_in && !today?.check_out && <Button onClick={checkOut} disabled={busy} variant="secondary"><LogOut className="h-4 w-4 mr-1" /> Check out</Button>}
                {today?.check_out && <Badge variant="secondary">Day complete</Badge>}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <h3 className="text-sm font-semibold mb-2 mt-6">Last 15 days</h3>
      <div className="rounded-lg border bg-card divide-y">
        {history.length === 0 && <p className="p-6 text-sm text-muted-foreground text-center">No history yet.</p>}
        {history.map((a) => (
          <div key={a.id} className="p-3 flex items-center justify-between gap-3 text-sm">
            <div>
              <p className="font-medium">{a.attendance_date}</p>
              <p className="text-xs text-muted-foreground flex items-center gap-1"><MapPin className="h-3 w-3" />{fmtTime(a.check_in)} → {fmtTime(a.check_out)}</p>
            </div>
            <div className="text-right">
              <Badge variant="secondary" className="capitalize text-[10px]">{a.status}</Badge>
              <p className="text-xs text-muted-foreground mt-1">{a.total_hours ? `${a.total_hours}h` : "—"}</p>
            </div>
          </div>
        ))}
      </div>
    </ListPageShell>
  );
}
