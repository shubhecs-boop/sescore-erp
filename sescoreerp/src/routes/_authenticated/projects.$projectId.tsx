import { createFileRoute, Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Can } from "@/components/role-gate";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Pencil, FileText, ClipboardList, Plus, FileDown, MapPin, Building2, UserCircle2, CalendarRange } from "lucide-react";
import { cn } from "@/lib/utils";
import { ProjectFormDrawer } from "@/components/projects/project-form-drawer";
import { HelpTip } from "@/components/projects/help-tip";
import { LangToggle } from "@/components/projects/lang-toggle";
import { ProjectTour, startProjectTour } from "@/components/projects/project-tour";
import { useLang } from "@/lib/project-i18n";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { HelpCircle, BookOpen, Compass } from "lucide-react";
import { fetchProjectBundle, computeProjectMetrics, resolveProjectView, canSee, STATUS_STYLE, HEALTH_STYLE, VIEW_LABEL, type ProjectView } from "@/lib/project-dashboard";
import { downloadProjectReportPdf } from "@/lib/project-report-pdf";
import { format } from "date-fns";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/projects/$projectId")({ component: ProjectLayout });

const TABS: { to: string; label: string; views: ProjectView[] }[] = [
  { to: "", label: "Overview", views: ["exec", "pm", "finance", "site", "viewer"] },
  { to: "/cockpit", label: "Cockpit", views: ["exec", "pm", "finance"] },
  { to: "/milestones", label: "Milestones", views: ["exec", "pm", "finance", "site", "viewer"] },
  { to: "/design-flow", label: "Design & Fire NOC", views: ["exec", "pm", "site", "viewer"] },
  { to: "/dsr", label: "Site Reports", views: ["exec", "pm", "site"] },
  { to: "/work-orders", label: "Work Orders", views: ["exec", "pm", "finance"] },
  { to: "/evm", label: "EVM", views: ["exec", "pm", "finance"] },
  { to: "/schedule-import", label: "Schedule Import", views: ["exec", "pm"] },
  { to: "/ra-bills", label: "RA Bills", views: ["exec", "pm", "finance"] },
  { to: "/sc-bills", label: "SC RA Bills", views: ["exec", "pm", "finance"] },
  { to: "/back-charges", label: "Back-charges", views: ["exec", "pm", "finance"] },
  { to: "/retention", label: "Retention", views: ["exec", "pm", "finance"] },
  { to: "/gallery", label: "Gallery", views: ["exec", "pm", "site", "viewer"] },
];

function ProjectLayout() {
  const { projectId } = Route.useParams();
  const loc = useLocation();
  const navigate = useNavigate();
  const { roles } = useAuth();
  const { t } = useLang();
  const view = resolveProjectView(roles);
  const base = `/projects/${projectId}`;
  const onOverview = loc.pathname === base || loc.pathname === base + "/";
  const [editOpen, setEditOpen] = useState(false);

  // The overview's "Getting started" chips ask this layout to open the Edit drawer.
  useEffect(() => {
    const open = () => setEditOpen(true);
    window.addEventListener("project:edit", open);
    return () => window.removeEventListener("project:edit", open);
  }, []);

  // The layout shares the overview's bundle query so the header never refetches separately.
  const { data: bundle, isLoading } = useQuery({
    queryKey: ["project-bundle", projectId],
    queryFn: () => fetchProjectBundle(projectId),
    staleTime: 30_000,
  });
  const project = bundle?.project;

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }
  if (!project) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        Project not found or you don't have access. <Link to="/projects" className="underline">Back to projects</Link>
      </div>
    );
  }

  const metrics = computeProjectMetrics(bundle);
  const health = HEALTH_STYLE[metrics.health];
  const tabs = TABS.filter((t) => t.views.includes(view));

  async function exportReport() {
    try {
      downloadProjectReportPdf(bundle!, metrics, view);
    } catch (e: any) {
      toast.error(e?.message ?? "Could not generate report");
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
        <Link to="/projects"><Button variant="ghost" size="sm"><ArrowLeft className="h-4 w-4 mr-1" />{t("Back")}</Button></Link>
        <div className="flex items-center gap-1.5 flex-wrap justify-end">
          <LangToggle />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" aria-label={t("Help")}><HelpCircle className="h-3.5 w-3.5 mr-1" /> {t("Help")}</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => { if (onOverview) startProjectTour(); else navigate({ to: base as any }).then(() => setTimeout(startProjectTour, 700)); }}>
                <Compass className="h-4 w-4 mr-2" /> {t("Take a tour")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate({ to: "/projects/glossary" as any })}>
                <BookOpen className="h-4 w-4 mr-2" /> {t("Glossary")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Can action="project.write">
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}><Pencil className="h-3.5 w-3.5 mr-1" /> {t("Edit project")}</Button>
          </Can>
          {canSee(view, "siteKpis") && (
            <Button variant="outline" size="sm" onClick={() => navigate({ to: `${base}/dsr` as any })}><ClipboardList className="h-3.5 w-3.5 mr-1" /> {t("Site report")}</Button>
          )}
          <Button variant="outline" size="sm" onClick={() => navigate({ to: "/dms" as any })}><FileText className="h-3.5 w-3.5 mr-1" /> {t("Documents")}</Button>
          <Can action="project.write">
            <Button variant="outline" size="sm" onClick={() => navigate({ to: `${base}/milestones` as any })}><Plus className="h-3.5 w-3.5 mr-1" /> {t("Add milestone")}</Button>
          </Can>
          {view !== "viewer" && (
            <Button size="sm" onClick={exportReport}><FileDown className="h-3.5 w-3.5 mr-1" /> {t("Project report")}</Button>
          )}
        </div>
      </div>

      <div className="mb-4">
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">{project.name}</h1>
          <Badge variant="outline" className={cn("capitalize", STATUS_STYLE[project.status])}>{String(project.status).replace("_", " ")}</Badge>
          <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium", health.cls)}>
            <span className={cn("h-1.5 w-1.5 rounded-full", health.dot)} /> {t(health.label)}
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="font-mono">{project.project_code ?? "—"}</span>
          <span className="inline-flex items-center gap-1"><Building2 className="h-3.5 w-3.5" /> {project.clients?.name ?? t("Internal")}</span>
          {project.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {project.location}</span>}
          <span className="inline-flex items-center gap-1"><UserCircle2 className="h-3.5 w-3.5" /> {bundle.pm?.full_name ?? t("No PM assigned")}</span>
          <span className="inline-flex items-center gap-1"><CalendarRange className="h-3.5 w-3.5" /> {project.start_date ? format(new Date(project.start_date), "dd MMM yyyy") : "—"} → {project.end_date ? format(new Date(project.end_date), "dd MMM yyyy") : "—"}</span>
          <Badge variant="secondary" className="text-[10px] inline-flex items-center gap-1">{t(VIEW_LABEL[view])} <HelpTip k="view" /></Badge>
        </div>
      </div>

      <div className="border-b mb-4 flex gap-1 overflow-x-auto" data-tour="tabs">
        {tabs.map((tab) => {
          const target = base + tab.to;
          const active = tab.to === "" ? onOverview : loc.pathname.startsWith(target);
          return (
            <Link key={tab.to} to={target as any} className={cn(
              "px-3 py-2 text-sm border-b-2 -mb-px whitespace-nowrap",
              active ? "border-primary font-semibold" : "border-transparent text-muted-foreground hover:text-foreground",
            )}>{t(tab.label)}</Link>
          );
        })}
      </div>

      <Outlet />

      <ProjectFormDrawer open={editOpen} onOpenChange={setEditOpen} project={project} />
      <ProjectTour autoStart={onOverview} />
    </div>
  );
}
