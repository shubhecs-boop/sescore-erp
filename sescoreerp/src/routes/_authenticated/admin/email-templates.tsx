import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { TEMPLATES } from "@/lib/email-templates/registry";
import { Mail } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/email-templates")({ component: EmailTemplatesPage });

function EmailTemplatesPage() {
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string>(Object.keys(TEMPLATES)[0]);
  const { data: overrides = [] } = useQuery({
    queryKey: ["email-overrides"],
    queryFn: async () => (await supabase.from("email_template_overrides" as never).select("*")).data ?? [],
  });
  const override = (overrides as any[]).find((o) => o.template_key === selected);
  const tpl = TEMPLATES[selected];
  const defaultSubject = typeof tpl?.subject === "function" ? tpl.subject(tpl.previewData ?? {}) : tpl?.subject ?? "";

  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [enabled, setEnabled] = useState(true);

  // sync when selection changes
  useState(() => {
    setSubject(override?.subject ?? defaultSubject);
    setBody(override?.body ?? "");
    setEnabled(override?.enabled ?? true);
  });

  const onPick = (key: string) => {
    setSelected(key);
    const o = (overrides as any[]).find((x) => x.template_key === key);
    const t = TEMPLATES[key];
    const ds = typeof t.subject === "function" ? t.subject(t.previewData ?? {}) : t.subject;
    setSubject(o?.subject ?? ds);
    setBody(o?.body ?? "");
    setEnabled(o?.enabled ?? true);
  };

  const save = useMutation({
    mutationFn: async () => {
      if (!subject.trim()) throw new Error("Subject required");
      const t = supabase.from("email_template_overrides" as never) as any;
      const { error } = await t.upsert({ template_key: selected, subject: subject.trim(), body, enabled }, { onConflict: "template_key" });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Override saved"); qc.invalidateQueries({ queryKey: ["email-overrides"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const revert = useMutation({
    mutationFn: async () => {
      if (!override) return;
      const { error } = await supabase.from("email_template_overrides" as never).delete().eq("template_key", selected);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Reverted to default"); qc.invalidateQueries({ queryKey: ["email-overrides"] }); setBody(""); setSubject(defaultSubject); setEnabled(true); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div>
      <PageHeader title="Email Templates" subtitle="Override subject/body for system-sent emails." />
      <div className="grid md:grid-cols-[280px_1fr] gap-4">
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-sm">Templates</CardTitle></CardHeader>
          <CardContent className="space-y-1 p-2">
            {Object.entries(TEMPLATES).map(([key, t]) => {
              const has = (overrides as any[]).some((o) => o.template_key === key);
              return (
                <button key={key} onClick={() => onPick(key)} className={`w-full text-left rounded px-2 py-2 text-sm flex items-center justify-between hover:bg-muted ${selected === key ? "bg-primary/10 text-primary" : ""}`}>
                  <span className="flex items-center gap-2"><Mail className="h-4 w-4" />{t.displayName ?? key}</span>
                  {has && <Badge variant="outline" className="text-[10px]">override</Badge>}
                </button>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">{TEMPLATES[selected]?.displayName ?? selected}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-3"><Switch checked={enabled} onCheckedChange={setEnabled} /><Label>Send this email</Label></div>
            <div><Label>Subject</Label><Input value={subject} onChange={(e) => setSubject(e.target.value)} /></div>
            <div><Label>Body (HTML/Markdown)</Label><Textarea rows={12} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Leave empty to use coded default" className="font-mono text-xs" /></div>
            <div className="text-xs text-muted-foreground">Variables available depend on the template. Defaults to the bundled React Email template if body is empty.</div>
            <div className="flex gap-2 pt-2">
              <Button onClick={() => save.mutate()} disabled={save.isPending}>Save override</Button>
              {override && <Button variant="outline" onClick={() => revert.mutate()} disabled={revert.isPending}>Revert to default</Button>}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
