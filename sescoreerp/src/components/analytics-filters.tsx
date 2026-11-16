import { useEffect, useState } from "react";
import { format } from "date-fns";
import { CalendarIcon, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface AnalyticsFilterValue {
  from?: Date;
  to?: Date;
  projectId: string; // "all" or uuid
  department: string; // "all" or text
}

export const emptyFilters: AnalyticsFilterValue = { projectId: "all", department: "all" };

export function AnalyticsFilters({
  value,
  onChange,
  showProject = true,
  showDepartment = true,
  showDateRange = true,
}: {
  value: AnalyticsFilterValue;
  onChange: (v: AnalyticsFilterValue) => void;
  showProject?: boolean;
  showDepartment?: boolean;
  showDateRange?: boolean;
}) {
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);

  useEffect(() => {
    if (showProject) {
      supabase.from("projects").select("id,name").order("name").then(({ data }) => {
        setProjects((data || []) as any);
      });
    }
    if (showDepartment) {
      supabase.from("employees").select("department").not("department", "is", null).then(({ data }) => {
        const set = new Set<string>();
        (data || []).forEach((r: any) => r.department && set.add(r.department));
        setDepartments(Array.from(set).sort());
      });
    }
  }, [showProject, showDepartment]);

  const hasAny = value.from || value.to || value.projectId !== "all" || value.department !== "all";

  return (
    <Card>
      <CardContent className="p-3 flex flex-wrap items-center gap-2">
        {showDateRange && (
          <>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className={cn("h-8 justify-start font-normal", !value.from && "text-muted-foreground")}>
                  <CalendarIcon className="h-3.5 w-3.5 mr-1.5" />
                  {value.from ? format(value.from, "dd MMM yy") : "From"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar mode="single" selected={value.from} onSelect={(d) => onChange({ ...value, from: d || undefined })} initialFocus className={cn("p-3 pointer-events-auto")} />
              </PopoverContent>
            </Popover>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className={cn("h-8 justify-start font-normal", !value.to && "text-muted-foreground")}>
                  <CalendarIcon className="h-3.5 w-3.5 mr-1.5" />
                  {value.to ? format(value.to, "dd MMM yy") : "To"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar mode="single" selected={value.to} onSelect={(d) => onChange({ ...value, to: d || undefined })} initialFocus className={cn("p-3 pointer-events-auto")} />
              </PopoverContent>
            </Popover>
          </>
        )}

        {showProject && (
          <Select value={value.projectId} onValueChange={(v) => onChange({ ...value, projectId: v })}>
            <SelectTrigger className="h-8 w-[180px]"><SelectValue placeholder="Project" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All projects</SelectItem>
              {projects.map((p) => (<SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>))}
            </SelectContent>
          </Select>
        )}

        {showDepartment && (
          <Select value={value.department} onValueChange={(v) => onChange({ ...value, department: v })}>
            <SelectTrigger className="h-8 w-[170px]"><SelectValue placeholder="Department" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All departments</SelectItem>
              {departments.map((d) => (<SelectItem key={d} value={d}>{d}</SelectItem>))}
            </SelectContent>
          </Select>
        )}

        {hasAny && (
          <Button variant="ghost" size="sm" className="h-8" onClick={() => onChange(emptyFilters)}>
            <X className="h-3.5 w-3.5 mr-1" /> Clear
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
