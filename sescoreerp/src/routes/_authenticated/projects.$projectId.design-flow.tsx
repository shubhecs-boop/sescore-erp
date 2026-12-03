import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { fetchProjectBundle } from "@/lib/project-dashboard";
import { DesignFlowWorkbench } from "@/components/design-flow/DesignFlowWorkbench";

export const Route = createFileRoute("/_authenticated/projects/$projectId/design-flow")({
  component: ProjectDesignFlowPage,
});

function ProjectDesignFlowPage() {
  const { projectId } = Route.useParams();
  const { data: bundle } = useQuery({
    queryKey: ["project-bundle", projectId],
    queryFn: () => fetchProjectBundle(projectId),
    staleTime: 30_000,
  });

  return (
    <DesignFlowWorkbench
      projectId={projectId}
      tenderId={bundle?.project?.tender_id ?? undefined}
      flowName={bundle?.project?.name ?? undefined}
    />
  );
}
