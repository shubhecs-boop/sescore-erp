import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Sends location pings to `employee_locations` every `intervalMs` while the
 * employee has an active (open) attendance record for today.
 * No-op when geolocation isn't available, employee not linked, or already checked out.
 */
export function useLivePings(employeeId: string | null, enabled: boolean, intervalMs = 5 * 60 * 1000) {
  const lastSent = useRef(0);

  useEffect(() => {
    if (!employeeId || !enabled) return;
    if (typeof navigator === "undefined" || !navigator.geolocation) return;

    let cancelled = false;
    let watchId: number | null = null;

    const send = (pos: GeolocationPosition) => {
      const now = Date.now();
      if (now - lastSent.current < intervalMs) return;
      lastSent.current = now;
      supabase.from("employee_locations").insert({
        employee_id: employeeId,
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
      }).then(({ error }) => {
        if (error) console.warn("[livePings] insert failed:", error.message);
      });
    };

    // Send one immediately
    navigator.geolocation.getCurrentPosition(
      (pos) => { if (!cancelled) { lastSent.current = 0; send(pos); } },
      () => {},
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );

    watchId = navigator.geolocation.watchPosition(
      (pos) => { if (!cancelled) send(pos); },
      (err) => console.warn("[livePings] watch error:", err.message),
      { enableHighAccuracy: true, timeout: 30000, maximumAge: 60000 },
    );

    return () => {
      cancelled = true;
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    };
  }, [employeeId, enabled, intervalMs]);
}
