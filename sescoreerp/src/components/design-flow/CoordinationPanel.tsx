import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { transitionDesignStage } from "@/lib/design-flow.functions";
import { COORDINATION_DISCIPLINES, DRAWING_DISCIPLINES } from "@/lib/design-flow-spec";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerBody, DrawerContent, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/detail-drawer";
import { CheckCircle2, FileText, Plus, Save, Users } from "lucide-react";
import { toast } from "sonner";

const COORD_STATUSES = [
  { value: "pending", label: "Pending" },
  { value: "under_review", label: "Under Review" },
  { value: "comments", label: "Comments Raised" },
  { value: "approved", label: "Approved" },
  { value: "approved_with_comments", label: "Approved w/ Comments" },
] as const;

export function CoordinationPanel({
  flow,
  stages,
  drawings,
  coordinations,
  onReload,
}: {
  flow: any;
  stages: any[];
  drawings: any[];
  coordinations: any[];
  onReload: () => void;
}) {
  const transitionFn = useServerFn(transitionDesignStage);
  const stageK = stages.find((s) => s.stage_code === "K");
  const stageL = stages.find((s) => s.stage_code === "L");

  const [drawOpen, setDrawOpen] = useState(false);
  const [newDraw, setNewDraw] = useState({
    drawing_no: "",
    title: "",
    discipline: "Fire Protection (General)",
    current_revision: "R0",
    remarks: "",
  });

  const [editCoord, setEditCoord] = useState<any | null>(null);
  const [newCoordOpen, setNewCoordOpen] = useState(false);
  const [newCoordDisc, setNewCoordDisc] = useState<string>(COORDINATION_DISCIPLINES[0]);
  const [newCoordPkg, setNewCoordPkg] = useState("Floor-wise Shop Drawings");

  const shopDrawings = drawings.filter((d) =>
    ["shop", "coordination", "for_construction"].includes(d.stage_category ?? ""),
  );

  const addShopDrawing = useMutation({
    mutationFn: async () => {
      if (!newDraw.drawing_no.trim() || !newDraw.title.trim()) {
        throw new Error("Drawing # and Title are required");
      }
      const db = supabase as any;
      const { error } = await db.from("drawing_register").insert({
        project_id: flow.project_id ?? null,
        design_flow_id: flow.id,
        drawing_no: newDraw.drawing_no.trim(),
        title: newDraw.title.trim(),
        discipline: newDraw.discipline,
        current_revision: newDraw.current_revision || "R0",
        status: "for_review",
        stage_category: "shop",
        remarks: newDraw.remarks || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Shop drawing added to register");
      setDrawOpen(false);
      setNewDraw({ drawing_no: "", title: "", discipline: "Fire Protection (General)", current_revision: "R0", remarks: "" });
      onReload();
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed to add drawing"),
  });

  const saveCoord = useMutation({
    mutationFn: async (row: any) => {
      const db = supabase as any;
      const isApproved = row.status === "approved" || row.status === "approved_with_comments";
      const { error } = await db
        .from("drawing_coordinations")
        .update({
          package_name: row.package_name || null,
          drawing_id: row.drawing_id || null,
          reviewer_name: row.reviewer_name || null,
          reviewer_org: row.reviewer_org || null,
          submitted_date: row.submitted_date || null,
          status: row.status,
          comments: row.comments || null,
          approved_at: isApproved ? (row.approved_at ?? new Date().toISOString()) : null,
        })
        .eq("id", row.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Coordination updated");
      setEditCoord(null);
      onReload();
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const addCoordRow = useMutation({
    mutationFn: async () => {
      const db = supabase as any;
      const { error } = await db.from("drawing_coordinations").insert({
        design_flow_id: flow.id,
        discipline: newCoordDisc,
        package_name: newCoordPkg.trim() || "Shop Drawing Package",
        status: "pending",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Coordination sign-off added");
      setNewCoordOpen(false);
      onReload();
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const markStage = useMutation({
    mutationFn: async ({ code, status }: { code: "K" | "L"; status: "completed" | "approved" }) => {
      await transitionFn({ data: { flowId: flow.id, stageCode: code, status } });
    },
    onSuccess: (_d, vars) => {
      toast.success(`Stage ${vars.code} marked ${vars.status}`);
      onReload();
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const approvedCount = coordinations.filter(
    (c) => c.status === "approved" || c.status === "approved_with_comments",
  ).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge variant="outline">K) Shop Drawings: {stageK?.status ?? "pending"}</Badge>
          <Badge variant="outline">L) MEP Coordination: {stageL?.status ?? "pending"} ({approvedCount}/{coordinations.length} approved)</Badge>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => markStage.mutate({ code: "K", status: "completed" })}>
            <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Complete Stage K
          </Button>
          <Button size="sm" onClick={() => markStage.mutate({ code: "L", status: "approved" })}>
            <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Approve Stage L (Coordination)
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* K) Shop Drawings */}
        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" />
              K) Shop Drawing Preparation
            </CardTitle>
            <Button size="sm" variant="outline" onClick={() => setDrawOpen(true)}>
              <Plus className="h-3.5 w-3.5 mr-1" /> Add Shop Drawing
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="text-xs text-muted-foreground">
              Floor-wise layouts, riser diagrams, pump room sections & equipment details.
            </p>
            {shopDrawings.length === 0 ? (
              <div className="text-sm text-muted-foreground text-center py-6 border rounded-md">
                No shop drawings linked yet. Add shop drawings or tag existing ones in Drawing Register.
              </div>
            ) : (
              <div className="divide-y border rounded-md">
                {shopDrawings.map((d) => (
                  <div key={d.id} className="p-2.5 flex items-center justify-between gap-2 text-sm">
                    <div className="min-w-0">
                      <div className="font-medium truncate">{d.title}</div>
                      <div className="text-xs text-muted-foreground font-mono">
                        {d.drawing_no} · {d.discipline} · {d.current_revision}
                      </div>
                    </div>
                    <Badge variant="outline" className="capitalize shrink-0">
                      {String(d.status).replace(/_/g, " ")}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* L) 5-Discipline Coordination */}
        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              L) Interdisciplinary Coordination & Approval
            </CardTitle>
            <Button size="sm" variant="outline" onClick={() => setNewCoordOpen(true)}>
              <Plus className="h-3.5 w-3.5 mr-1" /> Add Review
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="text-xs text-muted-foreground">
              Sign-offs required across Architect, Structure, HVAC, Electrical & Plumbing.
            </p>
            <div className="divide-y border rounded-md">
              {coordinations.map((c) => {
                const isOk = c.status === "approved" || c.status === "approved_with_comments";
                const isComment = c.status === "comments";
                return (
                  <div
                    key={c.id}
                    className="p-2.5 flex items-center justify-between gap-2 text-sm hover:bg-muted/30 cursor-pointer"
                    onClick={() => setEditCoord({ ...c })}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{c.discipline}</span>
                        {c.package_name && (
                          <span className="text-xs text-muted-foreground truncate">· {c.package_name}</span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {c.reviewer_name ? `${c.reviewer_name}${c.reviewer_org ? ` (${c.reviewer_org})` : ""}` : "No reviewer assigned"}
                        {c.comments ? ` · "${c.comments}"` : ""}
                      </div>
                    </div>
                    <Badge
                      variant={isOk ? "default" : isComment ? "destructive" : "outline"}
                      className="capitalize shrink-0"
                    >
                      {String(c.status).replace(/_/g, " ")}
                    </Badge>
                  </div>
                );
              })}
              {!coordinations.length && (
                <div className="text-sm text-muted-foreground text-center py-6">No coordination rows.</div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Add Shop Drawing Drawer */}
      <Drawer open={drawOpen} onOpenChange={setDrawOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>Add Shop Drawing (Stage K)</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Drawing # *</Label>
                <Input
                  value={newDraw.drawing_no}
                  onChange={(e) => setNewDraw((s) => ({ ...s, drawing_no: e.target.value }))}
                  placeholder="FP-SHP-FL01-001"
                />
              </div>
              <div>
                <Label>Revision</Label>
                <Input
                  value={newDraw.current_revision}
                  onChange={(e) => setNewDraw((s) => ({ ...s, current_revision: e.target.value }))}
                />
              </div>
            </div>
            <div>
              <Label>Discipline</Label>
              <Select
                value={newDraw.discipline}
                onValueChange={(v) => setNewDraw((s) => ({ ...s, discipline: v }))}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {DRAWING_DISCIPLINES.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Title *</Label>
              <Input
                value={newDraw.title}
                onChange={(e) => setNewDraw((s) => ({ ...s, title: e.target.value }))}
                placeholder="Floor-wise Hydrant & Sprinkler Layout / Riser Diagram"
              />
            </div>
            <div>
              <Label>Remarks</Label>
              <Textarea
                rows={2}
                value={newDraw.remarks}
                onChange={(e) => setNewDraw((s) => ({ ...s, remarks: e.target.value }))}
              />
            </div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setDrawOpen(false)}>Cancel</Button>
            <Button onClick={() => addShopDrawing.mutate()} disabled={addShopDrawing.isPending}>Save Drawing</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Edit Coordination Drawer */}
      <Drawer open={!!editCoord} onOpenChange={(o) => !o && setEditCoord(null)}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>Coordination Review — {editCoord?.discipline}</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            {editCoord && (
              <>
                <div>
                  <Label>Drawing Package</Label>
                  <Input
                    value={editCoord.package_name ?? ""}
                    onChange={(e) => setEditCoord((s: any) => ({ ...s, package_name: e.target.value }))}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Reviewer Name</Label>
                    <Input
                      value={editCoord.reviewer_name ?? ""}
                      onChange={(e) => setEditCoord((s: any) => ({ ...s, reviewer_name: e.target.value }))}
                      placeholder="Consultant / Lead"
                    />
                  </div>
                  <div>
                    <Label>Consultant / Org</Label>
                    <Input
                      value={editCoord.reviewer_org ?? ""}
                      onChange={(e) => setEditCoord((s: any) => ({ ...s, reviewer_org: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Submitted Date</Label>
                    <Input
                      type="date"
                      value={editCoord.submitted_date ?? ""}
                      onChange={(e) => setEditCoord((s: any) => ({ ...s, submitted_date: e.target.value }))}
                    />
                  </div>
                  <div>
                    <Label>Status</Label>
                    <Select
                      value={editCoord.status}
                      onValueChange={(v) => setEditCoord((s: any) => ({ ...s, status: v }))}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {COORD_STATUSES.map((st) => (
                          <SelectItem key={st.value} value={st.value}>{st.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <Label>Linked Drawing</Label>
                  <Select
                    value={editCoord.drawing_id ?? "__none__"}
                    onValueChange={(v) => setEditCoord((s: any) => ({ ...s, drawing_id: v === "__none__" ? null : v }))}
                  >
                    <SelectTrigger><SelectValue placeholder="Optional" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">— None —</SelectItem>
                      {drawings.map((d) => (
                        <SelectItem key={d.id} value={d.id}>{d.drawing_no} — {d.title}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Clash / Coordination Comments</Label>
                  <Textarea
                    rows={3}
                    value={editCoord.comments ?? ""}
                    onChange={(e) => setEditCoord((s: any) => ({ ...s, comments: e.target.value }))}
                    placeholder="Shaft clearance, beam soffit clash, electrical panel interlock..."
                  />
                </div>
              </>
            )}
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setEditCoord(null)}>Cancel</Button>
            <Button onClick={() => saveCoord.mutate(editCoord)} disabled={saveCoord.isPending}>
              <Save className="h-3.5 w-3.5 mr-1" /> Save
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Add Extra Coordination Row */}
      <Drawer open={newCoordOpen} onOpenChange={setNewCoordOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>Add Discipline Review</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div>
              <Label>Discipline</Label>
              <Select value={newCoordDisc} onValueChange={setNewCoordDisc}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {COORDINATION_DISCIPLINES.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Package Name</Label>
              <Input value={newCoordPkg} onChange={(e) => setNewCoordPkg(e.target.value)} />
            </div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setNewCoordOpen(false)}>Cancel</Button>
            <Button onClick={() => addCoordRow.mutate()} disabled={addCoordRow.isPending}>Add</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
