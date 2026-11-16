import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/** Module keys that industry presets can switch on/off. */
export const MODULE_KEYS = [
  "tenders", "boq", "procurement", "inventory", "projects", "subcontractors",
  "equipment", "hse", "quality", "finance", "hrms", "crm", "dms", "analytics",
] as const;
export type ModuleKey = (typeof MODULE_KEYS)[number];

export const MODULE_LABELS: Record<ModuleKey, string> = {
  tenders: "Tenders & Bidding",
  boq: "BOQ & Estimation",
  procurement: "Procurement & Vendors",
  inventory: "Inventory & Stores",
  projects: "Project Execution",
  subcontractors: "Subcontractors",
  equipment: "Plant & Equipment",
  hse: "Health & Safety",
  quality: "Quality / QA-QC",
  finance: "Finance & Accounting",
  hrms: "People & Payroll",
  crm: "CRM & Clients",
  dms: "Documents",
  analytics: "Analytics & Reports",
};

/** Route prefix -> module key. First match wins (longest prefixes first). */
const ROUTE_MODULES: [string, ModuleKey][] = [
  ["/tenders", "tenders"],
  ["/boq", "boq"],
  ["/bbs", "boq"],
  ["/procurement", "procurement"],
  ["/vendors", "procurement"],
  ["/inventory", "inventory"],
  ["/material-reconciliation", "projects"],
  ["/subcontractors", "subcontractors"],
  ["/projects", "projects"],
  ["/snags", "projects"],
  ["/drawings", "projects"],
  ["/handover", "projects"],
  ["/field", "projects"],
  ["/dsr", "projects"],
  ["/work-orders", "projects"],
  ["/equipment", "equipment"],
  ["/hse", "hse"],
  ["/quality", "quality"],
  ["/qa", "quality"],
  ["/finance", "finance"],
  ["/hrms", "hrms"],
  ["/crm", "crm"],
  ["/dms", "dms"],
  ["/analytics", "analytics"],
];

export function moduleForRoute(route: string): ModuleKey | null {
  const hit = ROUTE_MODULES.find(([p]) => route === p || route.startsWith(p + "/"));
  return hit ? hit[1] : null;
}

/**
 * A route is visible when it belongs to no module, or its module is enabled.
 * `enabled === null` means "not configured yet" and everything stays visible.
 */
export function isRouteModuleEnabled(route: string, enabled: ModuleKey[] | null): boolean {
  if (!enabled) return true;
  const key = moduleForRoute(route);
  if (!key) return true;
  return enabled.includes(key);
}

export interface CompanySetup {
  company_id: string | null;
  company_name: string | null;
  industry_code: string | null;
  enabled_modules: ModuleKey[] | null;
  setup_completed_at: string | null;
}

const EMPTY: CompanySetup = {
  company_id: null, company_name: null, industry_code: null,
  enabled_modules: null, setup_completed_at: null,
};

let cache: CompanySetup | null = null;

export function clearCompanySetupCache() { cache = null; }

/** Reads the signed-in user's company setup (industry + enabled modules). */
export function useCompanySetup() {
  const [setup, setSetup] = useState<CompanySetup>(cache ?? EMPTY);
  const [loading, setLoading] = useState(!cache);

  const load = useCallback(async () => {
    const { data: userRes } = await supabase.auth.getUser();
    const uid = userRes.user?.id;
    if (!uid) { setLoading(false); return; }
    const { data: prof } = await supabase.from("profiles").select("company_id").eq("id", uid).maybeSingle();
    if (!prof?.company_id) { setLoading(false); return; }
    const { data: co } = await supabase
      .from("companies")
      .select("id,name,industry_code,enabled_modules,setup_completed_at")
      .eq("id", prof.company_id)
      .maybeSingle();
    const next: CompanySetup = {
      company_id: prof.company_id,
      company_name: co?.name ?? null,
      industry_code: co?.industry_code ?? null,
      enabled_modules: (co?.enabled_modules as ModuleKey[] | null) ?? null,
      setup_completed_at: co?.setup_completed_at ?? null,
    };
    cache = next;
    setSetup(next);
    setLoading(false);
  }, []);

  useEffect(() => { if (!cache) load(); }, [load]);

  return { ...setup, loading, reload: async () => { cache = null; setLoading(true); await load(); } };
}
