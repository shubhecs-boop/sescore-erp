import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, Check, ArrowRight, ArrowLeft, Building2, Layers, ListChecks } from "lucide-react";
import { toast } from "sonner";
import { MODULE_KEYS, MODULE_LABELS, clearCompanySetupCache, type ModuleKey } from "@/lib/company-modules";
import { DEFAULT_BID_FORM, DEFAULT_COSTING, DEFAULT_STEPS } from "@/lib/tender-templates";

export const Route = createFileRoute("/_authenticated/admin/setup-wizard")({
  head: () => ({
    meta: [
      { title: "Company Setup Wizard — SESCORE ERP" },
      { name: "description", content: "Pick your industry type, switch modules on or off and create starter tender templates in three steps." },
      { property: "og:title", content: "Company Setup Wizard — SESCORE ERP" },
      { property: "og:description", content: "Pick your industry type, switch modules on or off and create starter tender templates." },
    ],
  }),
  component: SetupWizard,
});

interface Preset {
  id: string; code: string; name: string; description: string | null;
  enabled_modules: string[]; tender_categories: string[];
}

function SetupWizard() {
  const navigate = useNavigate();
  const [presets, setPresets] = useState<Preset[]>([]);
  const [company, setCompany] = useState<{ id: string; name: string; industry_code: string | null; enabled_modules: string[] | null; setup_completed_at: string | null } | null>(null);
  const [step, setStep] = useState(1);
  const [code, setCode] = useState<string>("");
  const [modules, setModules] = useState<ModuleKey[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [newCategory, setNewCategory] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { data: sess } = await supabase.auth.getSession();
        const uid = sess.session?.user?.id;
        const [{ data: p }, { data: prof }] = await Promise.all([
          supabase.from("industry_presets").select("*").eq("is_active", true).order("sort_order"),
          uid ? supabase.from("profiles").select("company_id").eq("id", uid).maybeSingle() : Promise.resolve({ data: null }),
        ]);
        setPresets((p ?? []) as Preset[]);
        if (prof?.company_id) {
          const { data: co } = await supabase
            .from("companies").select("id,name,industry_code,enabled_modules,setup_completed_at")
            .eq("id", prof.company_id).maybeSingle();
          if (co) {
            setCompany(co as any);
            if (co.industry_code) setCode(co.industry_code);
            if (co.enabled_modules) setModules(co.enabled_modules as ModuleKey[]);
            const preset = (p ?? []).find((x: any) => x.code === co.industry_code);
            if (preset) setCategories(preset.tender_categories ?? []);
          }
        }
      } catch (e: any) {
        toast.error(e?.message ?? "Could not load setup data");
      } finally {
        setLoading(false);
      }
    })();
  }, []);


  function choosePreset(preset: Preset) {
    setCode(preset.code);
    setModules(preset.enabled_modules as ModuleKey[]);
    setCategories(preset.tender_categories ?? []);
  }

  async function finish() {
    if (!company) return toast.error("No company linked to your profile");
    if (!code) return toast.error("Pick an industry type first");
    setSaving(true);
    try {
      const { error } = await supabase.from("companies").update({
        industry_code: code,
        enabled_modules: modules,
        setup_step: 3,
        setup_completed_at: new Date().toISOString(),
      }).eq("id", company.id);
      if (error) throw error;

      // Starter template per chosen tender category (skips ones that already exist)
      const { data: existing } = await supabase
        .from("tender_workflow_templates").select("id,name").eq("company_id", company.id);
      const have = new Set((existing ?? []).map((t) => t.name.toLowerCase()));
      const toCreate = categories.filter((c) => !have.has(`${c} bid`.toLowerCase()));
      for (const [i, cat] of toCreate.entries()) {
        const { data: created, error: tErr } = await supabase.from("tender_workflow_templates").insert({
          company_id: company.id,
          name: `${cat} bid`,
          tender_type: cat,
          category: cat,
          description: `Starter template created by the setup wizard for ${cat.toLowerCase()} tenders.`,
          is_default: i === 0,
          bid_form_schema: DEFAULT_BID_FORM as any,
          costing_template: DEFAULT_COSTING as any,
        }).select("id").single();
        if (tErr || !created) continue;
        await supabase.from("tender_workflow_template_steps").insert(
          DEFAULT_STEPS.map((s) => ({
            template_id: created.id, seq: s.seq, name: s.name, role: s.role,
            sla_hours: s.sla_hours, requires_approval: s.requires_approval,
            approver_role: s.approver_role, description: s.description,
            escalate_after_hours: s.escalate_after_hours, escalate_to_role: s.escalate_to_role,
          })),
        );
      }
      clearCompanySetupCache();
      toast.success("Setup saved — menus now match your industry");
      navigate({ to: "/tenders/workflow-templates" });
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="p-10 grid place-items-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  }

  const steps = [
    { n: 1, label: "Industry type", icon: Building2 },
    { n: 2, label: "Modules", icon: Layers },
    { n: 3, label: "Tender categories", icon: ListChecks },
  ];

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold">Company setup</h1>
        <p className="text-sm text-muted-foreground">
          Three steps: pick what your company does, confirm the modules you need, and name the tender categories you bid for.
          {company?.setup_completed_at && <> Last completed {new Date(company.setup_completed_at).toLocaleDateString()}.</>}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {steps.map((s) => {
          const Icon = s.icon;
          const done = step > s.n;
          return (
            <button key={s.n} onClick={() => setStep(s.n)}
              className={`flex items-center gap-2 rounded-md border px-3 py-2 text-sm ${step === s.n ? "border-primary text-foreground" : "text-muted-foreground"}`}>
              {done ? <Check className="h-4 w-4 text-emerald-600" /> : <Icon className="h-4 w-4" />}
              {s.n}. {s.label}
            </button>
          );
        })}
      </div>

      {step === 1 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {presets.map((p) => (
            <Card key={p.id} onClick={() => choosePreset(p)}
              className={`p-4 cursor-pointer transition ${code === p.code ? "ring-2 ring-primary" : "hover:bg-muted/40"}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="font-medium">{p.name}</div>
                {code === p.code && <Badge className="bg-emerald-600">Selected</Badge>}
              </div>
              {p.description && <p className="mt-1 text-sm text-muted-foreground">{p.description}</p>}
              <p className="mt-2 text-xs text-muted-foreground">{p.enabled_modules.length} modules · {p.tender_categories.length} categories</p>
            </Card>
          ))}
        </div>
      )}

      {step === 2 && (
        <Card className="p-4 space-y-3">
          <p className="text-sm text-muted-foreground">
            Turn off anything you don't use — those menus disappear for everyone in the company. You can come back any time.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {MODULE_KEYS.map((k) => (
              <label key={k} className="flex items-center gap-2 rounded-md border p-2 text-sm">
                <Checkbox
                  checked={modules.includes(k)}
                  onCheckedChange={(v) => setModules(v ? [...modules, k] : modules.filter((m) => m !== k))}
                />
                {MODULE_LABELS[k]}
              </label>
            ))}
          </div>
        </Card>
      )}

      {step === 3 && (
        <Card className="p-4 space-y-3">
          <p className="text-sm text-muted-foreground">
            Each category gets its own starter template with a bid form, a costing sheet and deadline-tracked steps.
          </p>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <Badge key={c} variant="outline" className="gap-1">
                {c}
                <button className="text-muted-foreground hover:text-destructive" onClick={() => setCategories(categories.filter((x) => x !== c))}>×</button>
              </Badge>
            ))}
            {categories.length === 0 && <span className="text-sm text-muted-foreground">No categories yet.</span>}
          </div>
          <div className="flex gap-2">
            <Input placeholder="Add a category, e.g. Solar EPC" value={newCategory} onChange={(e) => setNewCategory(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && newCategory.trim()) { setCategories([...new Set([...categories, newCategory.trim()])]); setNewCategory(""); } }} />
            <Button variant="outline" onClick={() => { if (newCategory.trim()) { setCategories([...new Set([...categories, newCategory.trim()])]); setNewCategory(""); } }}>Add</Button>
          </div>
        </Card>
      )}

      <div className="flex justify-between">
        <Button variant="outline" disabled={step === 1} onClick={() => setStep(step - 1)}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        {step < 3 ? (
          <Button disabled={step === 1 && !code} onClick={() => setStep(step + 1)}>
            Next <ArrowRight className="h-4 w-4 ml-1" />
          </Button>
        ) : (
          <Button onClick={finish} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 mr-1 animate-spin" />} Finish setup
          </Button>
        )}
      </div>
    </div>
  );
}
