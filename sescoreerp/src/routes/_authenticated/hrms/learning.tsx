import { createFileRoute } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ListPageShell } from "@/components/module-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger, DrawerFooter } from "@/components/detail-drawer";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Plus, Loader2, GraduationCap } from "lucide-react";

export const Route = createFileRoute("/_authenticated/hrms/learning")({
  component: withRoleGate("/hrms/learning", LearningPage),
});

interface Course { id: string; name: string; provider: string | null; hours: number | null; mandatory_for_roles: string[] | null; description: string | null; active: boolean; }
interface Emp { id: string; full_name: string; employee_code: string; }
interface Enrol { id: string; employee_id: string; course_id: string; status: string; enrolled_at: string; completed_at: string | null;
  employees?: { full_name: string }; learning_courses?: { name: string }; }

const STATUSES = ["enrolled","in_progress","completed","expired","dropped"] as const;

function LearningPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [emps, setEmps] = useState<Emp[]>([]);
  const [enrols, setEnrols] = useState<Enrol[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [c, e, en] = await Promise.all([
      supabase.from("learning_courses").select("*").order("created_at", { ascending: false }),
      supabase.from("employees").select("id, full_name, employee_code").eq("employment_status", "active").order("full_name"),
      supabase.from("learning_enrollments").select("*, employees(full_name), learning_courses(name)").order("enrolled_at", { ascending: false }),
    ]);
    setCourses((c.data ?? []) as Course[]);
    setEmps((e.data ?? []) as Emp[]);
    setEnrols((en.data ?? []) as Enrol[]);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const updateStatus = async (id: string, status: string) => {
    const patch: any = { status };
    if (status === "completed") patch.completed_at = new Date().toISOString();
    const { error } = await supabase.from("learning_enrollments").update(patch).eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Updated"); load(); }
  };

  return (
    <ListPageShell title="Learning Records" subtitle={`${courses.length} courses · ${enrols.length} enrolments`} action={null}>
      <Tabs defaultValue="courses">
        <TabsList>
          <TabsTrigger value="courses"><GraduationCap className="h-4 w-4 mr-1" /> Courses</TabsTrigger>
          <TabsTrigger value="enrols">Enrolments</TabsTrigger>
        </TabsList>

        <TabsContent value="courses" className="mt-4">
          <div className="flex justify-end mb-3"><CourseDrawer onSaved={load} /></div>
          {loading ? <Spinner /> : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {courses.map((c) => (
                <Card key={c.id}><CardContent className="p-4">
                  <p className="font-semibold">{c.name}</p>
                  <p className="text-xs text-muted-foreground">{c.provider || "Internal"} · {c.hours ?? "—"} h</p>
                  {c.description && <p className="text-xs mt-2 line-clamp-2">{c.description}</p>}
                  {c.mandatory_for_roles && c.mandatory_for_roles.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {c.mandatory_for_roles.map((r) => <Badge key={r} variant="outline" className="text-[10px]">Mandatory: {r}</Badge>)}
                    </div>
                  )}
                </CardContent></Card>
              ))}
              {courses.length === 0 && <EmptyCard text="No courses yet." />}
            </div>
          )}
        </TabsContent>

        <TabsContent value="enrols" className="mt-4">
          <div className="flex justify-end mb-3"><EnrolDrawer courses={courses.filter((c) => c.active)} emps={emps} onSaved={load} /></div>
          {loading ? <Spinner /> : (
            <Card><CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted/40"><tr>
                  <th className="text-left p-2">Employee</th><th className="text-left p-2">Course</th>
                  <th className="text-left p-2">Enrolled</th><th className="text-left p-2">Status</th>
                </tr></thead>
                <tbody>
                  {enrols.map((e) => (
                    <tr key={e.id} className="border-t">
                      <td className="p-2">{e.employees?.full_name}</td>
                      <td className="p-2">{e.learning_courses?.name}</td>
                      <td className="p-2">{new Date(e.enrolled_at).toLocaleDateString()}</td>
                      <td className="p-2">
                        <Select value={e.status} onValueChange={(v) => updateStatus(e.id, v)}>
                          <SelectTrigger className="h-7 w-36 text-[11px]"><SelectValue /></SelectTrigger>
                          <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                        </Select>
                      </td>
                    </tr>
                  ))}
                  {enrols.length === 0 && <tr><td colSpan={4} className="p-6 text-center text-muted-foreground">No enrolments yet.</td></tr>}
                </tbody>
              </table>
            </CardContent></Card>
          )}
        </TabsContent>
      </Tabs>
    </ListPageShell>
  );
}

function Spinner() { return <div className="grid place-items-center h-32"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>; }
function EmptyCard({ text }: { text: string }) { return <Card><CardContent className="p-6 text-sm text-muted-foreground text-center">{text}</CardContent></Card>; }

function CourseDrawer({ onSaved }: { onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ name: "", provider: "", hours: "", description: "", mandatory: "" });
  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild><Button><Plus className="h-4 w-4 mr-1" /> Add course</Button></DrawerTrigger>
      <DrawerContent>
        <DrawerHeader><DrawerTitle>New course</DrawerTitle></DrawerHeader>
        <form className="grid gap-3" onSubmit={async (e) => {
          e.preventDefault(); setBusy(true);
          const roles = f.mandatory.split(",").map((r) => r.trim()).filter(Boolean);
          const { error } = await supabase.from("learning_courses").insert({
            name: f.name, provider: f.provider || null, hours: f.hours ? Number(f.hours) : null,
            description: f.description || null, mandatory_for_roles: roles.length ? roles : null,
          });
          setBusy(false);
          if (error) toast.error(error.message);
          else { toast.success("Course added"); setOpen(false); setF({ name: "", provider: "", hours: "", description: "", mandatory: "" }); onSaved(); }
        }}>
          <div><Label>Name *</Label><Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Provider</Label><Input value={f.provider} onChange={(e) => setF({ ...f, provider: e.target.value })} /></div>
            <div><Label>Hours</Label><Input type="number" step="0.5" value={f.hours} onChange={(e) => setF({ ...f, hours: e.target.value })} /></div>
          </div>
          <div><Label>Description</Label><Textarea rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
          <div><Label>Mandatory for roles (comma separated)</Label><Input placeholder="hr, site_engineer" value={f.mandatory} onChange={(e) => setF({ ...f, mandatory: e.target.value })} /></div>
          <DrawerFooter><Button type="submit" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}</Button></DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}

function EnrolDrawer({ courses, emps, onSaved }: { courses: Course[]; emps: Emp[]; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [emp, setEmp] = useState(""); const [course, setCourse] = useState("");
  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild><Button disabled={!courses.length || !emps.length}><Plus className="h-4 w-4 mr-1" /> Enroll</Button></DrawerTrigger>
      <DrawerContent>
        <DrawerHeader><DrawerTitle>New enrolment</DrawerTitle></DrawerHeader>
        <form className="grid gap-3" onSubmit={async (e) => {
          e.preventDefault(); if (!emp || !course) return; setBusy(true);
          const { error } = await supabase.from("learning_enrollments").insert({ employee_id: emp, course_id: course, status: "enrolled" });
          setBusy(false);
          if (error) toast.error(error.message);
          else { toast.success("Enrolled"); setOpen(false); setEmp(""); setCourse(""); onSaved(); }
        }}>
          <div><Label>Employee *</Label>
            <Select value={emp} onValueChange={setEmp}><SelectTrigger><SelectValue placeholder="Pick employee" /></SelectTrigger>
              <SelectContent>{emps.map((e) => <SelectItem key={e.id} value={e.id}>{e.full_name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label>Course *</Label>
            <Select value={course} onValueChange={setCourse}><SelectTrigger><SelectValue placeholder="Pick course" /></SelectTrigger>
              <SelectContent>{courses.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <DrawerFooter><Button type="submit" disabled={busy || !emp || !course}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}</Button></DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
