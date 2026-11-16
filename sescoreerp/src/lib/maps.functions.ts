import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Forward geocode: address → { lat, lng, formatted_address }. */
export const geocodeAddress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ address: z.string().min(2).max(500) }).parse(d))
  .handler(async ({ data }) => {
    const GATEWAY = "https://connector-gateway.lovable.dev/google_maps";
    const lk = process.env.LOVABLE_API_KEY;
    const gk = process.env.GOOGLE_MAPS_API_KEY;
    if (!lk || !gk) throw new Error("Google Maps connector not configured");
    const headers = { Authorization: `Bearer ${lk}`, "X-Connection-Api-Key": gk };
    const url = `${GATEWAY}/maps/api/geocode/json?address=${encodeURIComponent(data.address)}`;
    const r = await fetch(url, { headers });
    if (!r.ok) throw new Error(`Geocode failed [${r.status}]: ${await r.text()}`);
    const body = (await r.json()) as {
      status: string;
      results: Array<{ formatted_address: string; geometry: { location: { lat: number; lng: number } } }>;
      error_message?: string;
    };
    if (body.status !== "OK" || !body.results?.[0]) throw new Error(body.error_message ?? `Geocode: ${body.status}`);
    const top = body.results[0];
    return {
      lat: top.geometry.location.lat,
      lng: top.geometry.location.lng,
      formatted_address: top.formatted_address,
    };
  });

/** Reverse geocode: lat/lng → formatted address. */
export const reverseGeocode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ lat: z.number(), lng: z.number() }).parse(d))
  .handler(async ({ data }) => {
    const GATEWAY = "https://connector-gateway.lovable.dev/google_maps";
    const lk = process.env.LOVABLE_API_KEY;
    const gk = process.env.GOOGLE_MAPS_API_KEY;
    if (!lk || !gk) throw new Error("Google Maps connector not configured");
    const headers = { Authorization: `Bearer ${lk}`, "X-Connection-Api-Key": gk };
    const url = `${GATEWAY}/maps/api/geocode/json?latlng=${data.lat},${data.lng}`;
    const r = await fetch(url, { headers });
    if (!r.ok) throw new Error(`Reverse geocode failed [${r.status}]: ${await r.text()}`);
    const body = (await r.json()) as {
      status: string;
      results: Array<{ formatted_address: string }>;
      error_message?: string;
    };
    if (body.status !== "OK" || !body.results?.[0]) throw new Error(body.error_message ?? `Reverse geocode: ${body.status}`);
    return { formatted_address: body.results[0].formatted_address };
  });
