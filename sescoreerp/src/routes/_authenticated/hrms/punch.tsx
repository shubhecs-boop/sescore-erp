import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useLivePings } from "@/hooks/use-live-pings";
import { ListPageShell } from "@/components/module-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Camera, Loader2, MapPin, LogIn, LogOut, RefreshCw, CheckCircle2, AlertTriangle, ShieldCheck, ShieldAlert } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { nearestSite, type SiteLite } from "@/lib/geo";

export const Route = createFileRoute("/_authenticated/hrms/punch")({ component: PunchPage });

interface AttRow {
  id: string;
  attendance_date: string;
  check_in: string | null;
  check_out: string | null;
  check_in_address: string | null;
  check_out_address: string | null;
  check_in_selfie_url: string | null;
  check_out_selfie_url: string | null;
  total_hours: number | null;
  status: string;
}

const ACCURACY_LIMIT_M = 150;

function fmtTime(t: string | null) {
  return t ? new Date(t).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "—";
}

async function reverseGeocode(lat: number, lng: number): Promise<string | null> {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`, {
      headers: { "Accept-Language": "en" },
    });
    if (!r.ok) return null;
    const j = await r.json();
    return j.display_name || null;
  } catch { return null; }
}

function PunchPage() {
  const { user } = useAuth();
  const [empId, setEmpId] = useState<string | null>(null);
  const [today, setToday] = useState<AttRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<"in" | "out" | null>(null);
  const [sites, setSites] = useState<SiteLite[]>([]);
  const [allowOutside, setAllowOutside] = useState(false);
  const [livePos, setLivePos] = useState<{ lat: number; lng: number; acc: number } | null>(null);

  // Camera state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const todayStr = new Date().toISOString().slice(0, 10);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const { data: emp } = await supabase.from("employees").select("id").eq("user_id", user.id).maybeSingle();
    if (!emp) { setLoading(false); return; }
    setEmpId(emp.id);
    const [{ data: t }, { data: s }] = await Promise.all([
      supabase.from("attendance").select("*").eq("employee_id", emp.id).eq("attendance_date", todayStr).maybeSingle(),
      supabase.from("sites").select("id, name, lat, lng, geofence_radius_m, project_id, address"),
    ]);
    setToday((t as AttRow | null) ?? null);
    setSites((s ?? []) as SiteLite[]);
    setLoading(false);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [user?.id]);

  // Live pings while shift is open
  const sessionOpen = !!today?.check_in && !today?.check_out;
  useLivePings(empId, sessionOpen);

  // Live position preview so user sees geofence status before punching
  useEffect(() => {
    if (!navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(
      (p) => setLivePos({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
      () => {},
      { enableHighAccuracy: true, maximumAge: 30000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  const preview = livePos ? nearestSite(livePos.lat, livePos.lng, sites) : null;
  const hasConfiguredSites = sites.some((s) => s.lat != null && s.lng != null);


  // Start / stop camera
  const startCamera = async () => {
    setCameraError(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = s;
      if (videoRef.current) {
        videoRef.current.srcObject = s;
        await videoRef.current.play();
        setCameraReady(true);
      }
    } catch (e: any) {
      setCameraError(e.message || "Couldn't access camera. Check browser permissions.");
    }
  };
  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraReady(false);
  };
  useEffect(() => () => stopCamera(), []);

  const captureSelfie = async (): Promise<Blob | null> => {
    const video = videoRef.current;
    if (!video || !cameraReady) return null;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", 0.7));
  };

  const getPosition = () => new Promise<GeolocationPosition>((res, rej) => {
    if (!navigator.geolocation) return rej(new Error("Geolocation not supported"));
    navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true, timeout: 15000 });
  });

  const doPunch = async (kind: "in" | "out") => {
    if (!user || !empId) return;
    if (!cameraReady) return toast.error("Start the camera first");
    setBusy(kind);
    try {
      const selfie = await captureSelfie();
      if (!selfie) throw new Error("Couldn't capture selfie");
      const pos = await getPosition();
      if (pos.coords.accuracy > ACCURACY_LIMIT_M) {
        throw new Error(`GPS accuracy ${Math.round(pos.coords.accuracy)} m is too low — please step outside or wait a moment.`);
      }
      // Upload selfie
      const path = `${user.id}/${todayStr}/${kind}-${Date.now()}.jpg`;
      const { error: upErr } = await supabase.storage.from("selfies").upload(path, selfie, { contentType: "image/jpeg", upsert: true });
      if (upErr) throw upErr;
      const address = await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
      const near = nearestSite(pos.coords.latitude, pos.coords.longitude, sites);
      if (hasConfiguredSites && !near?.inside && !allowOutside) {
        const msg = near
          ? `You're ${Math.round(near.distance)} m from ${near.site.name} (allowed ${near.site.geofence_radius_m ?? 200} m). Tick "Punch outside geofence" to override.`
          : `No site geofence matches your location. Tick "Punch outside geofence" to override.`;
        throw new Error(msg);
      }
      const siteId = near?.inside ? near.site.id : null;
      const now = new Date().toISOString();


      if (kind === "in") {
        const { error } = await supabase.from("attendance").upsert({
          employee_id: empId,
          attendance_date: todayStr,
          check_in: now,
          check_in_lat: pos.coords.latitude,
          check_in_lng: pos.coords.longitude,
          check_in_accuracy_m: pos.coords.accuracy,
          check_in_address: address,
          check_in_selfie_url: path,
          site_id: siteId,
          status: "present",
        }, { onConflict: "employee_id,attendance_date" });
        if (error) throw error;
        // also ping live location now
        await supabase.from("employee_locations").insert({
          employee_id: empId, lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy,
        });
        toast.success(near?.inside ? `Checked in at ${near.site.name}` : near ? `Checked in (outside ${near.site.name} by ${Math.round(near.distance)} m)` : "Checked in — have a good shift!");
      } else {
        if (!today?.check_in) throw new Error("No active check-in to close");
        const hours = Math.max(0, (Date.now() - new Date(today.check_in).getTime()) / 3600000);
        const { error } = await supabase.from("attendance").update({
          check_out: now,
          check_out_lat: pos.coords.latitude,
          check_out_lng: pos.coords.longitude,
          check_out_accuracy_m: pos.coords.accuracy,
          check_out_address: address,
          check_out_selfie_url: path,
          total_hours: Number(hours.toFixed(2)),
        }).eq("id", today.id);
        if (error) throw error;
        toast.success(`Checked out — ${hours.toFixed(2)} hrs logged`);
      }
      stopCamera();
      load();
    } catch (e: any) {
      toast.error(e.message);
    } finally { setBusy(null); }
  };

  const selfieUrl = (path: string | null) => path
    ? supabase.storage.from("selfies").createSignedUrl(path, 3600).then((r) => r.data?.signedUrl ?? null)
    : Promise.resolve(null);

  return (
    <ListPageShell title="Field Punch" subtitle="Selfie + GPS check-in / check-out. Live pings every 5 min while your shift is open.">
      {loading ? (
        <Card><CardContent className="p-6"><Loader2 className="h-5 w-5 animate-spin" /></CardContent></Card>
      ) : !empId ? (
        <Card><CardContent className="p-6 text-sm text-muted-foreground flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 mt-0.5 text-amber-500" />
          Your login isn't linked to an employee record yet. Ask HR to add an Employee row with your email.
        </CardContent></Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardContent className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold">Today · {todayStr}</p>
                <Badge variant="secondary" className={sessionOpen ? "bg-emerald-100 text-emerald-700" : ""}>
                  {today?.check_out ? "Day complete" : sessionOpen ? "Shift open" : "Not started"}
                </Badge>
              </div>

              <div className="aspect-[4/3] bg-muted rounded-md overflow-hidden relative grid place-items-center">
                <video ref={videoRef} className="w-full h-full object-cover" playsInline muted />
                {!cameraReady && (
                  <div className="absolute inset-0 grid place-items-center bg-muted/80">
                    {cameraError ? (
                      <div className="text-center p-4">
                        <AlertTriangle className="h-6 w-6 mx-auto text-destructive mb-1" />
                        <p className="text-xs text-destructive max-w-xs">{cameraError}</p>
                        <Button size="sm" variant="secondary" className="mt-2" onClick={startCamera}><RefreshCw className="h-3 w-3 mr-1" /> Retry</Button>
                      </div>
                    ) : (
                      <Button onClick={startCamera}><Camera className="h-4 w-4 mr-1" /> Enable camera</Button>
                    )}
                  </div>
                )}
              </div>

              {hasConfiguredSites && (
                <div className={`flex items-start gap-2 rounded-md border p-2 text-xs ${preview?.inside ? "border-emerald-200 bg-emerald-50 text-emerald-800" : preview ? "border-amber-200 bg-amber-50 text-amber-800" : "border-muted bg-muted/40 text-muted-foreground"}`}>
                  {preview?.inside ? <ShieldCheck className="h-4 w-4 mt-0.5" /> : <ShieldAlert className="h-4 w-4 mt-0.5" />}
                  <div className="flex-1">
                    {!livePos && <p>Waiting for GPS…</p>}
                    {livePos && preview?.inside && <p><b>Inside geofence · {preview.site.name}</b> ({Math.round(preview.distance)} m from centre, accuracy ±{Math.round(livePos.acc)} m)</p>}
                    {livePos && preview && !preview.inside && <p>Nearest site <b>{preview.site.name}</b> is <b>{Math.round(preview.distance)} m</b> away — outside {preview.site.geofence_radius_m ?? 200} m radius.</p>}
                    {livePos && !preview && <p>No site with coordinates configured near you.</p>}
                  </div>
                </div>
              )}
              {hasConfiguredSites && !preview?.inside && (
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Checkbox checked={allowOutside} onCheckedChange={(v) => setAllowOutside(v === true)} />
                  Punch outside geofence (will be flagged for review)
                </label>
              )}



              <div className="grid grid-cols-2 gap-2">
                <Button
                  size="lg"
                  disabled={!!busy || !!today?.check_in || !cameraReady}
                  onClick={() => doPunch("in")}
                >
                  {busy === "in" ? <Loader2 className="h-4 w-4 animate-spin" /> : <><LogIn className="h-4 w-4 mr-1" /> Check in</>}
                </Button>
                <Button
                  size="lg" variant="secondary"
                  disabled={!!busy || !sessionOpen || !cameraReady}
                  onClick={() => doPunch("out")}
                >
                  {busy === "out" ? <Loader2 className="h-4 w-4 animate-spin" /> : <><LogOut className="h-4 w-4 mr-1" /> Check out</>}
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground text-center">
                Requires camera + location permission. We discard frames with GPS accuracy worse than {ACCURACY_LIMIT_M} m.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4 space-y-4">
              <p className="text-sm font-semibold">Today's punches</p>
              <PunchSummary label="Check-in" iconColor="text-emerald-600" time={today?.check_in} address={today?.check_in_address} selfiePath={today?.check_in_selfie_url} />
              <PunchSummary label="Check-out" iconColor="text-rose-600" time={today?.check_out} address={today?.check_out_address} selfiePath={today?.check_out_selfie_url} />
              {today?.total_hours != null && (
                <div className="flex items-center gap-2 pt-2 border-t text-sm">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span className="font-medium">{today.total_hours} hours logged today</span>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </ListPageShell>
  );
}

function PunchSummary({ label, iconColor, time, address, selfiePath }: {
  label: string; iconColor: string; time: string | null | undefined;
  address: string | null | undefined; selfiePath: string | null | undefined;
}) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!selfiePath) { setUrl(null); return; }
    supabase.storage.from("selfies").createSignedUrl(selfiePath, 3600).then((r) => setUrl(r.data?.signedUrl ?? null));
  }, [selfiePath]);

  return (
    <div className="flex gap-3 items-start">
      <div className="h-16 w-16 rounded-md bg-muted overflow-hidden grid place-items-center shrink-0">
        {url ? <img src={url} alt={label} className="w-full h-full object-cover" /> : <Camera className="h-5 w-5 text-muted-foreground" />}
      </div>
      <div className="flex-1 min-w-0 text-sm">
        <p className="font-medium flex items-center gap-1.5"><MapPin className={`h-3.5 w-3.5 ${iconColor}`} /> {label}</p>
        <p className="text-xs text-muted-foreground">{fmtTime(time ?? null)}</p>
        {address && <p className="text-[11px] text-muted-foreground truncate" title={address}>{address}</p>}
      </div>
    </div>
  );
}
