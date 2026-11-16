import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Palette } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/branding")({ component: BrandingPage });

const KEYS = [
  { key: "app_name", label: "Application Name", type: "text", placeholder: "SESCORE ERP" },
  { key: "tagline", label: "Tagline", type: "text", placeholder: "One platform. Every department." },
  { key: "logo_url", label: "Logo URL", type: "url", placeholder: "https://…/logo.png" },
  { key: "favicon_url", label: "Favicon URL", type: "url", placeholder: "https://…/favicon.ico" },
  { key: "primary_color", label: "Primary Color", type: "color", placeholder: "#E1252B" },
  { key: "accent_color", label: "Accent Color", type: "color", placeholder: "#2B2B2D" },
  { key: "support_email", label: "Support Email", type: "email", placeholder: "support@…" },
  { key: "support_phone", label: "Support Phone", type: "text", placeholder: "+91…" },
  { key: "footer_text", label: "Footer Text", type: "text", placeholder: "© 2026 Company" },
  { key: "tender_notify_emails", label: "Default Tender Notification Emails (comma-separated)", type: "text", placeholder: "bids@company.com, director@company.com" },
];

function BrandingPage() {
  const qc = useQueryClient();
  const { data = [] } = useQuery({
    queryKey: ["branding"],
    queryFn: async () => (await supabase.from("branding_settings" as never).select("*")).data ?? [],
  });
  const [vals, setVals] = useState<Record<string, string>>({});

  useEffect(() => {
    const m: Record<string, string> = {};
    (data as any[]).forEach((r) => { m[r.key] = r.value ?? ""; });
    setVals(m);
  }, [data]);

  const save = useMutation({
    mutationFn: async () => {
      const t = supabase.from("branding_settings" as never) as any;
      const rows = KEYS.map((k) => ({ key: k.key, value: vals[k.key] ?? "" }));
      const { error } = await t.upsert(rows, { onConflict: "key" });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Branding saved"); qc.invalidateQueries({ queryKey: ["branding"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div>
      <PageHeader title="Branding" subtitle="Logo, colors, app name and support details." />
      <div className="grid md:grid-cols-[1fr_280px] gap-4">
        <Card>
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><Palette className="h-4 w-4" />Brand settings</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {KEYS.map((k) => (
              <div key={k.key}>
                <Label>{k.label}</Label>
                <Input type={k.type} placeholder={k.placeholder} value={vals[k.key] ?? ""} onChange={(e) => setVals({ ...vals, [k.key]: e.target.value })} />
              </div>
            ))}
            <Button onClick={() => save.mutate()} disabled={save.isPending}>Save branding</Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm">Preview</CardTitle></CardHeader>
          <CardContent>
            <div className="rounded border p-3 space-y-2">
              {vals.logo_url ? <img src={vals.logo_url} alt="Logo" className="h-10" /> : <div className="h-10 w-32 rounded bg-muted" />}
              <div className="text-lg font-semibold" style={{ color: vals.primary_color || undefined }}>{vals.app_name || "App Name"}</div>
              <div className="flex gap-2">
                <span className="h-6 w-6 rounded border" style={{ background: vals.primary_color || "#888" }} />
                <span className="h-6 w-6 rounded border" style={{ background: vals.accent_color || "#888" }} />
              </div>
              <div className="text-xs text-muted-foreground">{vals.footer_text || "Footer text"}</div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
