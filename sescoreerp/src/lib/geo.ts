// Geo helpers — haversine + nearest-site lookup
export interface SiteLite {
  id: string;
  name: string;
  lat: number | null;
  lng: number | null;
  geofence_radius_m: number | null;
  project_id?: string | null;
  address?: string | null;
}

export function haversineMeters(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371000;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const lat1 = toRad(aLat);
  const lat2 = toRad(bLat);
  const h = Math.sin(dLat / 2) ** 2 + Math.sin(dLng / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function nearestSite(lat: number, lng: number, sites: SiteLite[]) {
  let best: { site: SiteLite; distance: number; inside: boolean } | null = null;
  for (const s of sites) {
    if (s.lat == null || s.lng == null) continue;
    const d = haversineMeters(lat, lng, s.lat, s.lng);
    const radius = s.geofence_radius_m ?? 200;
    if (!best || d < best.distance) {
      best = { site: s, distance: d, inside: d <= radius };
    }
  }
  return best;
}
