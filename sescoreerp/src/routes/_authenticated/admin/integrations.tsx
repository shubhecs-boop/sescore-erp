import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Plug, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/integrations")({ component: IntegrationsPage });

const PROVIDERS = [
  { key: "tally", name: "Tally Export", desc: "Export vouchers and masters as Tally XML.", fields: ["company_name", "export_path"] },
  { key: "bank_statement", name: "Bank Statement Import", desc: "Map CSV/MT940 statements to bank ledger entries.", fields: ["bank_name", "account_no", "format"] },
  { key: "whatsapp", name: "WhatsApp Business", desc: "Send transactional messages via WhatsApp Cloud API.", fields: ["phone_number_id", "access_token", "default_template"] },
  { key: "gst_einvoice", name: "GST e-Invoice (IRN)", desc: "Generate IRN & QR via GSTN sandbox/prod.", fields: ["gstin", "client_id", "client_secret"] },
  { key: "sms_gateway", name: "SMS Gateway", desc: "OTP and alert SMS via approved DLT gateway.", fields: ["sender_id", "api_key", "url"] },
];

function IntegrationsPage() {
  const { data = [] } = useQuery({
    queryKey: ["integrations"],
    queryFn: async () => (await supabase.from("integration_settings" as never).select("*")).data ?? [],
  });

  return (
    <div>
      <PageHeader title="Integrations" subtitle="Tally, bank statements, WhatsApp, GSTN, SMS." />
      <div className="grid md:grid-cols-2 gap-4">
        {PROVIDERS.map((p) => <ProviderCard key={p.key} provider={p} current={(data as any[]).find((r) => r.provider === p.key)} />)}
      </div>
    </div>
  );
}

function ProviderCard({ provider, current }: { provider: typeof PROVIDERS[number]; current?: any }) {
  const qc = useQueryClient();
  const [config, setConfig] = useState<Record<string, string>>(() => current?.config ?? {});
  const [enabled, setEnabled] = useState<boolean>(!!current?.enabled);

  useEffect(() => {
    setConfig(current?.config ?? {});
    setEnabled(!!current?.enabled);
  }, [current]);

  const save = useMutation({
    mutationFn: async () => {
      const t = supabase.from("integration_settings" as never) as any;
      const { error } = await t.upsert({ provider: provider.key, config, enabled }, { onConflict: "provider" });
      if (error) throw error;
    },
    onSuccess: () => { toast.success(`${provider.name} saved`); qc.invalidateQueries({ queryKey: ["integrations"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center justify-between">
          <span className="flex items-center gap-2"><Plug className="h-4 w-4" />{provider.name}</span>
          {enabled && current?.enabled ? <Badge className="gap-1"><CheckCircle2 className="h-3 w-3" />Active</Badge> : <Badge variant="outline">Inactive</Badge>}
        </CardTitle>
        <p className="text-xs text-muted-foreground">{provider.desc}</p>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center gap-2"><Switch checked={enabled} onCheckedChange={setEnabled} /><Label className="text-sm">Enable</Label></div>
        {provider.fields.map((f) => (
          <div key={f}>
            <Label className="capitalize text-xs">{f.replace(/_/g, " ")}</Label>
            <Input value={config[f] ?? ""} onChange={(e) => setConfig({ ...config, [f]: e.target.value })} type={f.includes("secret") || f.includes("token") || f.includes("key") ? "password" : "text"} />
          </div>
        ))}
        <Button size="sm" onClick={() => save.mutate()} disabled={save.isPending}>Save</Button>
      </CardContent>
    </Card>
  );
}
