import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface Branding {
  app_name: string;
  logo_url: string;
  favicon_url: string;
  primary_color: string;
  accent_color: string;
  support_email: string;
  support_phone: string;
  footer_text: string;
  tagline: string;
  tender_notify_emails: string;
}

const DEFAULTS: Branding = {
  app_name: "SESCORE ERP",
  logo_url: "/ses-logo-dark.png",
  favicon_url: "/favicon.ico",
  primary_color: "#E1252B",
  accent_color: "#2B2B2D",
  support_email: "",
  support_phone: "",
  footer_text: `© ${new Date().getFullYear()} SESCORE ERP`,
  tagline: "Tenders, contracts & operations — one workspace.",
  tender_notify_emails: "",
};

export function useBranding(): Branding {
  const { data } = useQuery({
    queryKey: ["branding"],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data } = await supabase.from("branding_settings" as never).select("key,value");
      const map: Record<string, string> = {};
      (data as any[] | null)?.forEach((r) => { if (r.value) map[r.key] = r.value; });
      return map;
    },
  });
  const merged = { ...DEFAULTS, ...(data ?? {}) } as Branding;

  // Apply to document (title + favicon) reactively
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.title = merged.app_name;
    if (merged.favicon_url) {
      let link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
      if (!link) {
        link = document.createElement("link");
        link.rel = "icon";
        document.head.appendChild(link);
      }
      link.href = merged.favicon_url;
    }
  }, [merged.app_name, merged.favicon_url]);

  return merged;
}
