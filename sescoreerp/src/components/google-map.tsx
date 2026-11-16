import { useEffect, useRef } from "react";

/** Lightweight Google Map component. Uses the browser key from the Maps connector. */
export interface MapMarker { lat: number; lng: number; title?: string }

let loaderPromise: Promise<void> | null = null;
function loadMapsJs(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if ((window as any).google?.maps) return Promise.resolve();
  if (loaderPromise) return loaderPromise;
  const key = import.meta.env.VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY as string | undefined;
  const chan = import.meta.env.VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_TRACKING_ID as string | undefined;
  if (!key) return Promise.reject(new Error("Google Maps browser key missing"));
  loaderPromise = new Promise<void>((resolve, reject) => {
    (window as any).__initGMap = () => resolve();
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${key}&loading=async&callback=__initGMap${chan ? `&channel=${chan}` : ""}`;
    s.async = true; s.defer = true;
    s.onerror = () => reject(new Error("Failed to load Google Maps"));
    document.head.appendChild(s);
  });
  return loaderPromise;
}

export function GoogleMap({
  center, zoom = 13, markers = [], className = "h-72 w-full rounded-md border",
}: { center: { lat: number; lng: number }; zoom?: number; markers?: MapMarker[]; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let cancelled = false;
    loadMapsJs().then(() => {
      if (cancelled || !ref.current) return;
      const g = (window as any).google.maps;
      const map = new g.Map(ref.current, { center, zoom, disableDefaultUI: false });
      markers.forEach((m) => new g.Marker({ position: { lat: m.lat, lng: m.lng }, map, title: m.title }));
    }).catch((e) => {
      if (ref.current) ref.current.textContent = e.message ?? "Map failed to load";
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center.lat, center.lng, zoom, JSON.stringify(markers)]);
  return <div ref={ref} className={className} />;
}
