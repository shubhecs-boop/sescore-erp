import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Upload, FileText } from "lucide-react";
import { toast } from "sonner";
import { useState } from "react";
import { format } from "date-fns";
import { parseXer, parseCsv, type XerTask } from "@/lib/xer-parser";

export const Route = createFileRoute("/_authenticated/projects/$projectId/schedule-import")({
  component: ScheduleImportPage,
});

function ScheduleImportPage() {
  const { projectId } = Route.useParams();
  const qc = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<XerTask[]>([]);
  const [sourceType, setSourceType] = useState<"xer" | "csv">("xer");

  const project = useQuery({
    queryKey: ["project", projectId],
    queryFn: async () => (await supabase.from("projects").select("name,project_code").eq("id", projectId).maybeSingle()).data,
  });

  const history = useQuery({
    queryKey: ["schedule-imports", projectId],
    queryFn: async () =>
      (
        await supabase
          .from("project_schedule_imports" as never)
          .select("*")
          .eq("project_id", projectId)
          .order("imported_at", { ascending: false })
      ).data ?? [],
  });

  async function loadFile(f: File) {
    const text = await f.text();
    const isXer = f.name.toLowerCase().endsWith(".xer");
    setSourceType(isXer ? "xer" : "csv");
    const tasks = isXer ? parseXer(text) : parseCsv(text);
    setFile(f);
    setPreview(tasks);
    if (tasks.length === 0) toast.warning("No tasks parsed. Check file format.");
    else toast.success(`Parsed ${tasks.length} tasks`);
  }

  const importIt = useMutation({
    mutationFn: async () => {
      if (preview.length === 0) throw new Error("Nothing to import");
      // Map XER tasks → project_milestones. Weight is evenly distributed across imported tasks.
      const weight = +(100 / preview.length).toFixed(4);
      const rows = preview.map((t, i) => ({
        project_id: projectId,
        name: t.task_name.slice(0, 250),
        target_date: t.end_date,
        completion_pct: Math.min(100, Math.max(0, t.complete_pct || 0)),
        weightage_pct: weight,
        status: t.complete_pct >= 100 ? "completed" : t.complete_pct > 0 ? "in_progress" : "pending",
        sort_order: i + 1,
        notes: `Imported from ${file?.name ?? "schedule"} • code ${t.task_code}`,
      }));
      // Insert in batches of 100
      for (let i = 0; i < rows.length; i += 100) {
        const slice = rows.slice(i, i + 100);
        const { error } = await supabase.from("project_milestones").insert(slice as any);
        if (error) throw error;
      }
      const { error: e2 } = await supabase.from("project_schedule_imports" as never).insert({
        project_id: projectId,
        source_type: sourceType,
        source_filename: file?.name ?? null,
        task_count: preview.length,
        milestone_count: rows.length,
      } as never);
      if (e2) throw e2;
    },
    onSuccess: () => {
      toast.success("Schedule imported");
      setFile(null);
      setPreview([]);
      qc.invalidateQueries({ queryKey: ["schedule-imports", projectId] });
      qc.invalidateQueries({ queryKey: ["milestones", projectId] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/projects/$projectId" params={{ projectId }}>
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4 mr-1" /> Back
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold">Schedule import — {project.data?.name}</h1>
          <p className="text-sm text-muted-foreground">Primavera P6 (.xer) or CSV (code,name,start,end,complete_pct)</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Upload file</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Input
            type="file"
            accept=".xer,.csv,.txt"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) loadFile(f);
            }}
          />
          {file && (
            <p className="text-sm text-muted-foreground">
              <FileText className="h-4 w-4 inline mr-1" /> {file.name} — {preview.length} tasks parsed
            </p>
          )}
          <Button onClick={() => importIt.mutate()} disabled={preview.length === 0 || importIt.isPending}>
            <Upload className="h-4 w-4 mr-1" /> Import as milestones
          </Button>
        </CardContent>
      </Card>

      {preview.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Preview ({preview.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto max-h-[400px]">
              <table className="w-full text-sm">
                <thead className="text-left text-muted-foreground border-b sticky top-0 bg-background">
                  <tr>
                    <th className="py-2">Code</th>
                    <th>Name</th>
                    <th>Start</th>
                    <th>End</th>
                    <th>% complete</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.slice(0, 200).map((t, i) => (
                    <tr key={i} className="border-b">
                      <td className="py-1">{t.task_code}</td>
                      <td>{t.task_name}</td>
                      <td>{t.start_date ?? "—"}</td>
                      <td>{t.end_date ?? "—"}</td>
                      <td>{t.complete_pct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {preview.length > 200 && (
                <p className="text-xs text-muted-foreground mt-2">Showing first 200 of {preview.length}</p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Import history</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground border-b">
                <tr>
                  <th className="py-2">Date</th>
                  <th>File</th>
                  <th>Source</th>
                  <th>Tasks</th>
                  <th>Milestones</th>
                </tr>
              </thead>
              <tbody>
                {(history.data ?? []).map((h: any) => (
                  <tr key={h.id} className="border-b">
                    <td className="py-2">{format(new Date(h.imported_at), "dd MMM yyyy HH:mm")}</td>
                    <td>{h.source_filename ?? "—"}</td>
                    <td>
                      <Badge variant="outline">{h.source_type}</Badge>
                    </td>
                    <td>{h.task_count}</td>
                    <td>{h.milestone_count}</td>
                  </tr>
                ))}
                {(history.data ?? []).length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-muted-foreground">
                      No imports yet
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
