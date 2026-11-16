import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Building2, FileText, Sparkles, Headphones, ArrowRight } from "lucide-react";

export const Route = createFileRoute("/_authenticated/crm/")({ component: CRMHub });

function CRMHub() {
  const { data: kpis } = useQuery({
    queryKey: ["crm-kpis"],
    queryFn: async () => {
      const [c, l, openLeads, comp, openComp] = await Promise.all([
        supabase.from("clients").select("id", { count: "exact", head: true }),
        supabase.from("leads").select("id", { count: "exact", head: true }),
        supabase.from("leads").select("id", { count: "exact", head: true }).not("stage", "in", "(won,lost)"),
        supabase.from("complaints").select("id", { count: "exact", head: true }),
        supabase.from("complaints").select("id", { count: "exact", head: true }).eq("status", "open"),
      ]);
      const { data: pipeline } = await supabase.from("leads").select("est_value,stage").not("stage", "in", "(won,lost)");
      const pipelineValue = (pipeline ?? []).reduce((s, r: any) => s + Number(r.est_value ?? 0), 0);
      return { clients: c.count ?? 0, leads: l.count ?? 0, openLeads: openLeads.count ?? 0, complaints: comp.count ?? 0, openComp: openComp.count ?? 0, pipelineValue };
    },
  });

  return (
    <div>
      <PageHeader title="CRM" subtitle="Clients, leads by category, quotations and after-sales tickets." />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <Kpi label="Clients" value={kpis?.clients ?? "—"} icon={Building2} to="/crm/clients" />
        <Kpi label="Open leads" value={kpis?.openLeads ?? "—"} icon={Sparkles} to="/crm/leads" />
        <Kpi label="Pipeline value" value={kpis ? `₹${(kpis.pipelineValue/100000).toFixed(1)}L` : "—"} icon={Sparkles} accent />
        <Kpi label="Open complaints" value={kpis?.openComp ?? "—"} icon={Headphones} to="/crm/complaints" />
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
        <QuickCard to="/crm/clients" icon={Building2} title="Clients" desc="Master list with interaction log." />
        <QuickCard to="/crm/leads" icon={Sparkles} title="Lead pipeline" desc="Clients, architects, MEP, security/ELV, PMC, contractors, govt, OEMs — by category." />
        <QuickCard to="/crm/quotations" icon={FileText} title="Quotations" desc="Quotes for qualified leads and clients." />
        <QuickCard to="/crm/complaints" icon={Headphones} title="Complaints" desc="After-sales tickets and AMC issues." />
      </div>
    </div>
  );
}

function Kpi({ label, value, icon: Icon, to, accent }: any) {
  const inner = (
    <Card className={accent ? "border-primary/30 bg-primary/5" : ""}>
      <CardContent className="p-3 flex items-center justify-between">
        <div><div className="text-xs text-muted-foreground">{label}</div><div className="text-2xl font-bold mt-0.5">{value}</div></div>
        <Icon className="h-5 w-5 text-muted-foreground" />
      </CardContent>
    </Card>
  );
  return to ? <Link to={to}>{inner}</Link> : inner;
}
function QuickCard({ to, icon: Icon, title, desc }: any) {
  return <Link to={to}><Card className="hover:border-primary/40 transition-colors h-full"><CardContent className="p-4">
    <div className="flex items-start gap-3"><div className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary shrink-0"><Icon className="h-5 w-5" /></div>
    <div className="flex-1"><div className="font-semibold flex items-center gap-1">{title}<ArrowRight className="h-3.5 w-3.5" /></div><p className="text-xs text-muted-foreground mt-1">{desc}</p></div></div>
  </CardContent></Card></Link>;
}
