import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  DESIGN_PHASES,
  DESIGN_STAGES,
  STAGE_STATUS_META,
  type DesignStageCode,
  type DesignStageStatus,
} from "@/lib/design-flow-spec";
import { cn } from "@/lib/utils";
import { ArrowRight, CheckCircle2, GitBranch, RotateCcw, AlertTriangle } from "lucide-react";

export interface DesignStageRow {
  id: string;
  stage_code: DesignStageCode;
  status: DesignStageStatus;
  title: string;
  description: string | null;
  target_date: string | null;
  completed_at: string | null;
  assigned_to: string | null;
  notes: string | null;
  data: Record<string, unknown>;
  attachments: string[];
}

export function DesignFlowChart({
  stages,
  currentStage,
  selectedCode,
  onSelectStage,
  tenderOnly = false,
}: {
  stages: DesignStageRow[];
  currentStage: string;
  selectedCode: string;
  onSelectStage: (code: DesignStageCode) => void;
  tenderOnly?: boolean;
}) {
  const byCode = new Map(stages.map((s) => [s.stage_code, s]));
  const visiblePhases = tenderOnly
    ? DESIGN_PHASES.filter((p) => p.key === "tender_input" || p.key === "engineering")
    : DESIGN_PHASES;

  const applicableStages = DESIGN_STAGES.filter((s) =>
    visiblePhases.some((p) => p.key === s.phase),
  );
  const doneCount = applicableStages.filter((def) => {
    const st = byCode.get(def.code)?.status;
    return st === "completed" || st === "approved" || st === "na";
  }).length;
  const pct = applicableStages.length ? Math.round((doneCount / applicableStages.length) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3">
        <div className="flex items-center gap-3">
          <div className="text-sm font-medium">
            Overall Flow Progress: <span className="font-bold">{doneCount}/{applicableStages.length}</span> stages ({pct}%)
          </div>
          <Badge variant="outline" className="font-mono">
            Active Stage: {currentStage}
          </Badge>
        </div>
        <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-slate-300" /> Pending</span>
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-sky-500" /> In Progress</span>
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Submitted</span>
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Observations</span>
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Approved / Done</span>
        </div>
      </div>

      <Progress value={pct} className="h-2" />

      <div className="grid gap-3">
        {visiblePhases.map((phase) => {
          const phaseStages = DESIGN_STAGES.filter((s) => s.phase === phase.key);
          return (
            <Card key={phase.key} className="overflow-hidden">
              <CardContent className="p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <Badge variant="outline" className={cn("font-semibold", phase.badgeClass)}>
                    {phase.label}
                  </Badge>
                  {phase.key === "fspa" && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-300">
                      <RotateCcw className="h-3 w-3" /> Loop: G (Observations) → H (Revise) → F (Resubmit)
                    </span>
                  )}
                  {phase.key === "fsca" && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-orange-700 dark:text-orange-300">
                      <RotateCcw className="h-3 w-3" /> Loop: O/N (Observations) → P (Rectify) → N (Re-inspect)
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-stretch gap-2">
                  {phaseStages.map((def, idx) => {
                    const row = byCode.get(def.code);
                    const status: DesignStageStatus = row?.status ?? "pending";
                    const meta = STAGE_STATUS_META[status];
                    const isActive = currentStage === def.code;
                    const isSelected = selectedCode === def.code;
                    const isDone = status === "completed" || status === "approved";

                    return (
                      <div key={def.code} className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectStage(def.code)}
                          className={cn(
                            "text-left rounded-lg border-2 p-2.5 w-[205px] transition-all hover:shadow-sm cursor-pointer",
                            meta.nodeClass,
                            isSelected && "ring-2 ring-primary ring-offset-1",
                            isActive && !isSelected && "ring-1 ring-primary/60",
                          )}
                        >
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span className="inline-flex items-center gap-1 font-mono text-xs font-bold">
                              <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-background/80 border text-[11px]">
                                {def.code}
                              </span>
                              {def.isDecision && <GitBranch className="h-3 w-3 text-amber-600" />}
                              {def.isLoopTarget && <RotateCcw className="h-3 w-3 text-sky-600" />}
                            </span>
                            <Badge variant="outline" className={cn("text-[10px] px-1.5 py-0", meta.badgeClass)}>
                              {isDone && <CheckCircle2 className="h-2.5 w-2.5 mr-0.5" />}
                              {status === "observations" && <AlertTriangle className="h-2.5 w-2.5 mr-0.5" />}
                              {meta.label}
                            </Badge>
                          </div>
                          <div className="text-xs font-semibold leading-snug line-clamp-1">{def.title}</div>
                          <div className="text-[11px] text-muted-foreground leading-tight mt-0.5 line-clamp-2">
                            {def.subtitle}
                          </div>
                          {def.loopNote && (
                            <div className="mt-1 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                              ↺ {def.loopNote}
                            </div>
                          )}
                        </button>
                        {idx < phaseStages.length - 1 && (
                          <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0 hidden sm:block" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
